package safqa.app.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import safqa.app.dto.AdminDashboardResponse;
import safqa.app.dto.AdminDashboardResponse.CategoryStat;
import safqa.app.dto.AdminDashboardResponse.DailyPoint;
import safqa.app.dto.AdminDashboardResponse.RecentBid;
import safqa.app.dto.AdminDashboardResponse.StatusCount;
import safqa.app.dto.AdminDashboardResponse.TopAuction;
import safqa.app.dto.AdminDashboardResponse.Totals;
import safqa.app.dto.AdminUserResponse;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * استعلامات القراءة فقط الخاصة بلوحة تحكم المسؤول.
 * Reporting aggregates are plain SQL, so no entity graph is loaded just to be counted.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminService {

    static final int MIN_DAYS = 7;
    static final int MAX_DAYS = 90;

    private final JdbcClient jdbc;

    public AdminDashboardResponse getDashboard(int requestedDays) {
        int days = Math.max(MIN_DAYS, Math.min(MAX_DAYS, requestedDays));
        LocalDate today = LocalDate.now();
        LocalDate firstDay = today.minusDays(days - 1L);

        return new AdminDashboardResponse(
                getTotals(firstDay),
                getDaily(firstDay, days),
                getStatusCounts(),
                getCategories(),
                getTopAuctions(),
                getRecentBids()
        );
    }

    private Totals getTotals(LocalDate firstDay) {
        LocalDateTime now = LocalDateTime.now();
        return jdbc.sql("""
                        SELECT
                          (SELECT COUNT(*) FROM users) AS users,
                          (SELECT COUNT(*) FROM users WHERE created_at >= :from) AS new_users,
                          (SELECT COUNT(*) FROM auctions) AS auctions,
                          (SELECT COUNT(*) FROM auctions WHERE status = 'ACTIVE') AS active,
                          (SELECT COUNT(*) FROM auctions
                             WHERE status = 'ACTIVE' AND end_time BETWEEN :now AND :tomorrow) AS ending,
                          (SELECT COUNT(*) FROM bids) AS bids,
                          (SELECT COALESCE(SUM(current_price), 0) FROM auctions
                             WHERE status = 'COMPLETED') AS sales,
                          (SELECT COALESCE(SUM(amount), 0) FROM wallet_transactions
                             WHERE type = 'COMMISSION') AS commission,
                          (SELECT COALESCE(SUM(held_balance), 0) FROM wallets) AS held
                        """)
                .param("from", firstDay.atStartOfDay())
                .param("now", now)
                .param("tomorrow", now.plusHours(24))
                .query((rs, i) -> new Totals(
                        rs.getLong("users"), rs.getLong("new_users"),
                        rs.getLong("auctions"), rs.getLong("active"), rs.getLong("ending"),
                        rs.getLong("bids"), rs.getBigDecimal("sales"),
                        rs.getBigDecimal("commission"), rs.getBigDecimal("held")))
                .single();
    }

    /** One point per day, including days without any activity. */
    private List<DailyPoint> getDaily(LocalDate firstDay, int days) {
        Map<LocalDate, Long> bids = new HashMap<>();
        jdbc.sql("SELECT created_at::date AS day, COUNT(*) AS total FROM bids "
                        + "WHERE created_at >= :from GROUP BY 1")
                .param("from", firstDay.atStartOfDay())
                .query(rs -> {
                    bids.put(rs.getObject("day", LocalDate.class), rs.getLong("total"));
                });

        Map<LocalDate, BigDecimal> commission = new HashMap<>();
        jdbc.sql("SELECT created_at::date AS day, SUM(amount) AS total FROM wallet_transactions "
                        + "WHERE type = 'COMMISSION' AND created_at >= :from GROUP BY 1")
                .param("from", firstDay.atStartOfDay())
                .query(rs -> {
                    commission.put(rs.getObject("day", LocalDate.class), rs.getBigDecimal("total"));
                });

        return firstDay.datesUntil(firstDay.plusDays(days))
                .map(day -> new DailyPoint(day, bids.getOrDefault(day, 0L),
                        commission.getOrDefault(day, BigDecimal.ZERO)))
                .toList();
    }

    private List<StatusCount> getStatusCounts() {
        return jdbc.sql("SELECT status, COUNT(*) AS total FROM auctions GROUP BY status ORDER BY total DESC, status")
                .query((rs, i) -> new StatusCount(rs.getString("status"), rs.getLong("total")))
                .list();
    }

    private List<CategoryStat> getCategories() {
        return jdbc.sql("""
                        SELECT p.category, COUNT(DISTINCT a.id) AS auctions, COUNT(b.id) AS bids
                        FROM auctions a
                        JOIN products p ON p.id = a.product_id
                        LEFT JOIN bids b ON b.auction_id = a.id
                        GROUP BY p.category
                        ORDER BY bids DESC, p.category
                        """)
                .query((rs, i) -> new CategoryStat(
                        rs.getString("category"), rs.getLong("auctions"), rs.getLong("bids")))
                .list();
    }

    private List<TopAuction> getTopAuctions() {
        return jdbc.sql("""
                        SELECT a.id, p.title, a.status, a.current_price, COUNT(b.id) AS bids
                        FROM auctions a
                        JOIN products p ON p.id = a.product_id
                        JOIN bids b ON b.auction_id = a.id
                        GROUP BY a.id, p.title
                        ORDER BY bids DESC, a.current_price DESC
                        LIMIT 5
                        """)
                .query((rs, i) -> new TopAuction(
                        rs.getLong("id"), rs.getString("title"), rs.getString("status"),
                        rs.getBigDecimal("current_price"), rs.getLong("bids")))
                .list();
    }

    private List<RecentBid> getRecentBids() {
        return jdbc.sql("""
                        SELECT b.id, b.auction_id, p.title, u.full_name, b.amount, b.created_at
                        FROM bids b
                        JOIN auctions a ON a.id = b.auction_id
                        JOIN products p ON p.id = a.product_id
                        JOIN users u ON u.id = b.bidder_id
                        ORDER BY b.created_at DESC, b.id DESC
                        LIMIT 8
                        """)
                .query((rs, i) -> new RecentBid(
                        rs.getLong("id"), rs.getLong("auction_id"), rs.getString("title"),
                        rs.getString("full_name"), rs.getBigDecimal("amount"),
                        rs.getObject("created_at", LocalDateTime.class)))
                .list();
    }

    public Page<AdminUserResponse> getUsers(String search, Pageable pageable) {
        String term = search == null ? "" : search.trim().toLowerCase();
        // strpos keeps % and _ literal, unlike LIKE.
        String where = " WHERE :term = '' OR strpos(lower(u.full_name), :term) > 0"
                + " OR strpos(lower(u.email), :term) > 0 OR strpos(u.phone_number, :term) > 0";

        List<AdminUserResponse> rows = jdbc.sql("""
                        SELECT u.id, u.full_name, u.email, u.phone_number, u.role, u.created_at,
                               COALESCE(w.available_balance, 0) AS available,
                               COALESCE(w.held_balance, 0) AS held,
                               (SELECT COUNT(*) FROM auctions a WHERE a.seller_id = u.id) AS auctions,
                               (SELECT COUNT(*) FROM bids b WHERE b.bidder_id = u.id) AS bids
                        FROM users u
                        LEFT JOIN wallets w ON w.user_id = u.id
                        """ + where + " ORDER BY u.created_at DESC, u.id DESC LIMIT :size OFFSET :offset")
                .param("term", term)
                .param("size", pageable.getPageSize())
                .param("offset", pageable.getOffset())
                .query((rs, i) -> new AdminUserResponse(
                        rs.getLong("id"), rs.getString("full_name"), rs.getString("email"),
                        rs.getString("phone_number"), rs.getString("role"),
                        rs.getObject("created_at", LocalDateTime.class),
                        rs.getBigDecimal("available"), rs.getBigDecimal("held"),
                        rs.getLong("auctions"), rs.getLong("bids")))
                .list();

        Long total = jdbc.sql("SELECT COUNT(*) FROM users u" + where)
                .param("term", term)
                .query(Long.class)
                .single();
        return new PageImpl<>(rows, pageable, total);
    }
}
