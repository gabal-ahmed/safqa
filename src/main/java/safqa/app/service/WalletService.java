package safqa.app.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import safqa.app.config.AuctionProperties;
import safqa.app.dto.DepositHoldResponse;
import safqa.app.dto.SettlementResponse;
import safqa.app.dto.TopUpRequest;
import safqa.app.dto.WalletResponse;
import safqa.app.dto.WalletTransactionResponse;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.HoldStatus;
import safqa.app.enums.TransactionType;
import safqa.app.exception.AuctionClosedException;
import safqa.app.exception.InsufficientBalanceException;
import safqa.app.exception.ResourceNotFoundException;
import safqa.app.mapper.WalletMapper;
import safqa.app.model.Auction;
import safqa.app.model.DepositHold;
import safqa.app.model.User;
import safqa.app.model.Wallet;
import safqa.app.model.WalletTransaction;
import safqa.app.repository.AuctionRepository;
import safqa.app.repository.DepositHoldRepository;
import safqa.app.repository.UserRepository;
import safqa.app.repository.WalletRepository;
import safqa.app.repository.WalletTransactionRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class WalletService {

    private final WalletRepository walletRepository;
    private final WalletTransactionRepository walletTransactionRepository;
    private final DepositHoldRepository depositHoldRepository;
    private final AuctionRepository auctionRepository;
    private final UserRepository userRepository;
    private final AuctionProperties auctionProperties;
    private final WalletMapper walletMapper;

    /**
     * شحن رصيد المحفظة مع قفل تشاؤمي لمنع الـ Race Conditions
     *
     * @param userId معرف المستخدم
     * @param amount المبلغ المراد شحنه
     * @return بيانات المحفظة المحدثة
     */
    @Transactional
    public WalletResponse topUp(Long userId, BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("مبلغ الشحن يجب أن يكون أكبر من الصفر");
        }

        Wallet wallet = walletRepository.findByUserIdForUpdate(userId)
                .orElseGet(() -> createWalletForUser(userId));

        wallet.setAvailableBalance(wallet.getAvailableBalance().add(amount));
        Wallet savedWallet = walletRepository.save(wallet);

        WalletTransaction tx = WalletTransaction.builder()
                .wallet(savedWallet)
                .type(TransactionType.TOPUP)
                .amount(amount)
                .description("شحن رصيد المحفظة بمبلغ " + amount)
                .build();
        walletTransactionRepository.save(tx);

        log.info("Wallet topped up successfully. UserId: {}, Amount: {}, New Available Balance: {}",
                userId, amount, savedWallet.getAvailableBalance());

        return walletMapper.toResponse(savedWallet);
    }

    /**
     * شحن رصيد المحفظة عبر TopUpRequest
     */
    @Transactional
    public WalletResponse topUp(Long userId, TopUpRequest request) {
        if (request == null || request.getAmount() == null) {
            throw new IllegalArgumentException("طلب الشحن غير صالح");
        }
        return topUp(userId, request.getAmount());
    }

    /**
     * حجز مبلغ التأمين لدخول المزاد مع قفل تشاؤمي
     *
     * @param userId    معرف المستخدم الراغب بدخول المزاد
     * @param auctionId معرف المزاد
     * @return تفاصيل مبلغ التأمين المحجوز
     */
    @Transactional
    public DepositHoldResponse holdDeposit(Long userId, Long auctionId) {
        Auction auction = auctionRepository.findById(auctionId)
                .orElseThrow(() -> new ResourceNotFoundException("المزاد غير موجود برقم: " + auctionId));

        // الحالة قد تبقى ACTIVE للحظات بعد انتهاء الوقت حتى تتم التسوية، لذلك نفحص الوقت أيضاً
        boolean open = auction.getStatus() == AuctionStatus.ACTIVE || auction.getStatus() == AuctionStatus.SCHEDULED;
        if (!open || !auction.getEndTime().isAfter(LocalDateTime.now())) {
            throw new AuctionClosedException("لا يمكن حجز تأمين لمزاد مغلق أو منتهي الصلاحية");
        }

        if (auction.getSeller() != null && auction.getSeller().getId().equals(userId)) {
            throw new IllegalStateException("لا يمكن للبائع حجز تأمين على مزاده الخاص");
        }

        BigDecimal depositAmount = auction.getDepositAmount();
        if (depositAmount == null || depositAmount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalStateException("مبلغ التأمين للمزاد غير محدد أو غير صالح: " + depositAmount);
        }

        // التحقق مما إذا كان التأمين محجوزاً بالفعل مسبقاً (Idempotent)
        Optional<DepositHold> existingHoldOpt = depositHoldRepository.findByUserIdAndAuctionId(userId, auctionId);
        if (existingHoldOpt.isPresent() && existingHoldOpt.get().getStatus() == HoldStatus.HELD) {
            log.info("Deposit is already held for user: {} and auction: {}", userId, auctionId);
            return walletMapper.toDepositHoldResponse(existingHoldOpt.get());
        }

        // قفل تشاؤمي على محفظة المستخدم
        Wallet wallet = walletRepository.findByUserIdForUpdate(userId)
                .orElseThrow(() -> new ResourceNotFoundException("المحفظة غير موجودة للمستخدم رقم: " + userId));

        if (wallet.getAvailableBalance().compareTo(depositAmount) < 0) {
            throw new InsufficientBalanceException("الرصيد المتاح (" + wallet.getAvailableBalance()
                    + ") غير كافٍ لحجز مبلغ التأمين المطلوب (" + depositAmount + ")");
        }

        // خصم من الرصيد المتاح وإضافة إلى الرصيد المحجوز
        wallet.setAvailableBalance(wallet.getAvailableBalance().subtract(depositAmount));
        wallet.setHeldBalance(wallet.getHeldBalance().add(depositAmount));
        walletRepository.save(wallet);

        // إنشاء أو تحديث سجل حجز التأمين
        DepositHold depositHold = existingHoldOpt.orElseGet(() -> DepositHold.builder()
                .user(wallet.getUser())
                .auction(auction)
                .build());

        depositHold.setAmount(depositAmount);
        depositHold.setStatus(HoldStatus.HELD);
        DepositHold savedHold = depositHoldRepository.save(depositHold);

        // تسجيل العملية المالية
        WalletTransaction tx = WalletTransaction.builder()
                .wallet(wallet)
                .type(TransactionType.HOLD)
                .amount(depositAmount)
                .referenceId(auctionId)
                .description("حجز مبلغ التأمين للمزاد رقم " + auctionId)
                .build();
        walletTransactionRepository.save(tx);

        log.info("Deposit held successfully. User: {}, Auction: {}, Amount: {}", userId, auctionId, depositAmount);
        return walletMapper.toDepositHoldResponse(savedHold);
    }

    /**
     * فك حجز التأمين لمستخدم معين في مزاد معين مع قفل تشاؤمي
     *
     * @param userId    معرف المستخدم
     * @param auctionId معرف المزاد
     */
    @Transactional
    public void releaseDeposit(Long userId, Long auctionId) {
        Optional<DepositHold> holdOpt = depositHoldRepository.findByUserIdAndAuctionId(userId, auctionId);
        if (holdOpt.isEmpty()) {
            log.warn("No deposit hold found for user: {} and auction: {}", userId, auctionId);
            return;
        }

        DepositHold hold = holdOpt.get();
        if (hold.getStatus() != HoldStatus.HELD) {
            log.info("Deposit hold for user: {} and auction: {} is already in status: {}",
                    userId, auctionId, hold.getStatus());
            return;
        }

        Wallet wallet = walletRepository.findByUserIdForUpdate(userId)
                .orElseThrow(() -> new ResourceNotFoundException("المحفظة غير موجودة للمستخدم رقم: " + userId));

        BigDecimal holdAmount = hold.getAmount();
        BigDecimal actualHeld = wallet.getHeldBalance();
        BigDecimal releaseAmount = actualHeld.min(holdAmount);

        wallet.setHeldBalance(actualHeld.subtract(releaseAmount));
        wallet.setAvailableBalance(wallet.getAvailableBalance().add(releaseAmount));
        walletRepository.save(wallet);

        hold.setStatus(HoldStatus.RELEASED);
        depositHoldRepository.save(hold);

        WalletTransaction tx = WalletTransaction.builder()
                .wallet(wallet)
                .type(TransactionType.UNHOLD)
                .amount(releaseAmount)
                .referenceId(auctionId)
                .description("فك حجز مبلغ التأمين للمزاد رقم " + auctionId)
                .build();
        walletTransactionRepository.save(tx);

        log.info("Deposit released successfully. User: {}, Auction: {}, Amount: {}",
                userId, auctionId, releaseAmount);
    }

    /**
     * فك الحجز لجميع المشاركين الخاسرين في مزاد
     *
     * @param auctionId معرف المزاد
     * @param winnerId  معرف الفائز (يتم استثناؤه من فك الحجز)
     * @return عدد المشاركين الذين تم فك الحجز لهم
     */
    @Transactional
    public int releaseLosingDeposits(Long auctionId, Long winnerId) {
        List<DepositHold> activeHolds = depositHoldRepository.findByAuctionIdAndStatus(auctionId, HoldStatus.HELD);
        int count = 0;

        for (DepositHold hold : activeHolds) {
            Long participantId = hold.getUser().getId();
            if (winnerId == null || !participantId.equals(winnerId)) {
                releaseDeposit(participantId, auctionId);
                count++;
            }
        }

        log.info("Released deposits for {} losing participants in auction: {}", count, auctionId);
        return count;
    }

    /**
     * تسوية المبلغ واقتطاع العمولة للفائز والمنصة والبائع (settle):
     * - قفل تشاؤمي على المزاد وعلى محافظ الفائز والبائع بترتيب يمنع الـ Deadlock.
     * - خصم المبلغ المتبقي من رصيد الفائز المتاح وتطبيق التأمين المحجوز.
     * - حساب عمولة المنصة وإيداع الصافي للبائع.
     * - فك حجز مبالغ التأمين لجميع الخاسرين.
     * - تغيير حالة المزاد إلى COMPLETED، أو PENDING_PAYMENT إن لم يكفِ رصيد الفائز.
     *
     * @param auctionId معرف المزاد المراد تسويته
     * @return نتيجة التسوية المالية الكاملة
     */
    @Transactional
    public SettlementResponse settle(Long auctionId) {
        // قفل تشاؤمي على المزاد لضمان عدم تسويته بالتزامن
        Auction auction = auctionRepository.findByIdForUpdate(auctionId)
                .orElseThrow(() -> new ResourceNotFoundException("المزاد غير موجود برقم: " + auctionId));

        if (auction.getStatus() == AuctionStatus.COMPLETED) {
            throw new IllegalStateException("تمت تسوية هذا المزاد مسبقاً بنجاح");
        }

        User winner = auction.getWinner();
        User seller = auction.getSeller();

        // في حال انتهى المزاد بدون فائز (لم تتم أي مزايدة)
        if (winner == null) {
            int releasedCount = releaseLosingDeposits(auctionId, null);
            auction.setStatus(AuctionStatus.ENDED);
            auctionRepository.save(auction);

            log.info("Auction {} closed without winner. Released {} deposits.", auctionId, releasedCount);
            return SettlementResponse.builder()
                    .auctionId(auctionId)
                    .status(AuctionStatus.ENDED)
                    .refundedParticipantsCount(releasedCount)
                    .settledAt(LocalDateTime.now())
                    .message("تم إغلاق المزاد بدون فائز وفك حجز مبالغ التأمين لجميع المشاركين")
                    .build();
        }

        BigDecimal finalPrice = auction.getCurrentPrice() != null ? auction.getCurrentPrice() : auction.getStartingPrice();

        // حساب عمولة المنصة ومستحقات البائع
        BigDecimal commissionRate = auctionProperties.getCommissionPercentage() != null
                ? auctionProperties.getCommissionPercentage()
                : new BigDecimal("0.03");
        BigDecimal commissionAmount = finalPrice.multiply(commissionRate).setScale(4, RoundingMode.HALF_UP);
        BigDecimal sellerPayout = finalPrice.subtract(commissionAmount);

        // جلب مبلغ التأمين المحجوز للفائز
        Optional<DepositHold> winnerHoldOpt = depositHoldRepository.findByUserIdAndAuctionId(winner.getId(), auctionId);
        BigDecimal depositHeld = BigDecimal.ZERO;
        DepositHold winnerHold = null;
        if (winnerHoldOpt.isPresent() && winnerHoldOpt.get().getStatus() == HoldStatus.HELD) {
            winnerHold = winnerHoldOpt.get();
            depositHeld = winnerHold.getAmount();
        }

        // المبلغ المتبقي لدفعه من الرصيد المتاح للفائز (قيمة المزاد - التأمين المحجوز)
        BigDecimal remainingToPay = finalPrice.subtract(depositHeld);
        if (remainingToPay.compareTo(BigDecimal.ZERO) < 0) {
            remainingToPay = BigDecimal.ZERO;
        }

        // حماية ضد الـ Deadlock: قفل المحافظ بترتيب محدد وفق المعرف (User ID)
        Long winnerId = winner.getId();
        Long sellerId = seller.getId();
        Wallet winnerWallet;
        Wallet sellerWallet;

        if (winnerId.compareTo(sellerId) < 0) {
            winnerWallet = walletRepository.findByUserIdForUpdate(winnerId)
                    .orElseThrow(() -> new ResourceNotFoundException("محفظة الفائز غير موجودة برقم: " + winnerId));
            sellerWallet = walletRepository.findByUserIdForUpdate(sellerId)
                    .orElseThrow(() -> new ResourceNotFoundException("محفظة البائع غير موجودة برقم: " + sellerId));
        } else {
            sellerWallet = walletRepository.findByUserIdForUpdate(sellerId)
                    .orElseThrow(() -> new ResourceNotFoundException("محفظة البائع غير موجودة برقم: " + sellerId));
            winnerWallet = walletRepository.findByUserIdForUpdate(winnerId)
                    .orElseThrow(() -> new ResourceNotFoundException("محفظة الفائز غير موجودة برقم: " + winnerId));
        }

        // التحقق من كفاية الرصيد المتاح للفائز لسداد باقي القيمة
        if (winnerWallet.getAvailableBalance().compareTo(remainingToPay) < 0) {
            // لا نرمي استثناءً هنا: الاستثناء يلغي المعاملة فيبقى المزاد ACTIVE وتتكرر التسوية بلا نهاية.
            // يبقى تأمين الفائز محجوزاً، ويمكن إعادة التسوية من لوحة الإدارة بعد شحن رصيده.
            int refundedCount = releaseLosingDeposits(auctionId, winnerId);
            auction.setStatus(AuctionStatus.PENDING_PAYMENT);
            auctionRepository.save(auction);

            log.warn("Auction {} is pending payment. Winner {} has {} available but owes {}. Refunded: {}",
                    auctionId, winnerId, winnerWallet.getAvailableBalance(), remainingToPay, refundedCount);
            return SettlementResponse.builder()
                    .auctionId(auctionId)
                    .status(AuctionStatus.PENDING_PAYMENT)
                    .winnerId(winnerId)
                    .sellerId(sellerId)
                    .finalPrice(finalPrice)
                    .refundedParticipantsCount(refundedCount)
                    .settledAt(LocalDateTime.now())
                    .message("انتهى المزاد، لكن رصيد الفائز لا يكفي لسداد المبلغ المتبقي. المزاد بانتظار الدفع")
                    .build();
        }

        // 1. معالجة محفظة الفائز:
        // خصم المتبقي من الرصيد المتاح
        winnerWallet.setAvailableBalance(winnerWallet.getAvailableBalance().subtract(remainingToPay));
        // خصم مبلغ التأمين من الرصيد المحجوز
        BigDecimal actualHeldDeduction = winnerWallet.getHeldBalance().min(depositHeld);
        winnerWallet.setHeldBalance(winnerWallet.getHeldBalance().subtract(actualHeldDeduction));
        walletRepository.save(winnerWallet);

        // تطبيق التأمين المحجوز للفائز
        if (winnerHold != null) {
            winnerHold.setStatus(HoldStatus.APPLIED);
            depositHoldRepository.save(winnerHold);
        }

        // تسجيل حركة التسوية للفائز
        WalletTransaction winnerTx = WalletTransaction.builder()
                .wallet(winnerWallet)
                .type(TransactionType.SETTLEMENT)
                .amount(finalPrice)
                .referenceId(auctionId)
                .description("تسوية قيمة الفوز بالمزاد رقم " + auctionId + " (تأمين: " + depositHeld + " + مدفوع: " + remainingToPay + ")")
                .build();
        walletTransactionRepository.save(winnerTx);

        // 2. معالجة محفظة البائع:
        // إيداع صافي القيمة بعد خصم العمولة
        sellerWallet.setAvailableBalance(sellerWallet.getAvailableBalance().add(sellerPayout));
        walletRepository.save(sellerWallet);

        // تسجيل مستحقات البائع
        WalletTransaction sellerPayoutTx = WalletTransaction.builder()
                .wallet(sellerWallet)
                .type(TransactionType.PAYOUT)
                .amount(sellerPayout)
                .referenceId(auctionId)
                .description("مستحقات بيع المزاد رقم " + auctionId + " بعد خصم عمولة المنصة")
                .build();
        walletTransactionRepository.save(sellerPayoutTx);

        // تسجيل حركة اقتطاع عمولة المنصة
        WalletTransaction commissionTx = WalletTransaction.builder()
                .wallet(sellerWallet)
                .type(TransactionType.COMMISSION)
                .amount(commissionAmount)
                .referenceId(auctionId)
                .description("عمولة المنصة من المزاد رقم " + auctionId + " (" + commissionRate.multiply(BigDecimal.valueOf(100)) + "%)")
                .build();
        walletTransactionRepository.save(commissionTx);

        // 3. فك حجز مبالغ التأمين للمشاركين الخاسرين
        int releasedCount = releaseLosingDeposits(auctionId, winnerId);

        // 4. تحديث حالة المزاد إلى مكتمل
        auction.setStatus(AuctionStatus.COMPLETED);
        auctionRepository.save(auction);

        log.info("Auction {} successfully settled. Winner: {}, Seller: {}, Final Price: {}, Commission: {}, Seller Payout: {}, Refunded: {}",
                auctionId, winnerId, sellerId, finalPrice, commissionAmount, sellerPayout, releasedCount);

        return SettlementResponse.builder()
                .auctionId(auctionId)
                .status(AuctionStatus.COMPLETED)
                .winnerId(winnerId)
                .sellerId(sellerId)
                .finalPrice(finalPrice)
                .depositApplied(depositHeld)
                .remainingPaid(remainingToPay)
                .commissionAmount(commissionAmount)
                .sellerPayout(sellerPayout)
                .refundedParticipantsCount(releasedCount)
                .settledAt(LocalDateTime.now())
                .message("تمت تسوية المزاد بنجاح واقتطاع العمولة وتحويل مستحقات البائع وفك حجز الخاسرين")
                .build();
    }

    /**
     * الاستعلام عن محفظة مستخدم معين
     */
    @Transactional(readOnly = true)
    public WalletResponse getWalletByUserId(Long userId) {
        Wallet wallet = walletRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("المحفظة غير موجودة للمستخدم رقم: " + userId));
        return walletMapper.toResponse(wallet);
    }

    /**
     * جلب سجل الحركات المالية لمحفظة المستخدم مع التصفح (Pagination)
     */
    @Transactional(readOnly = true)
    public Page<WalletTransactionResponse> getTransactions(Long userId, Pageable pageable) {
        Wallet wallet = walletRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("المحفظة غير موجودة للمستخدم رقم: " + userId));
        return walletTransactionRepository.findByWalletId(wallet.getId(), pageable)
                .map(walletMapper::toTransactionResponse);
    }

    /**
     * جلب آخر العمليات المالية لمحفظة المستخدم
     */
    @Transactional(readOnly = true)
    public List<WalletTransactionResponse> getRecentTransactions(Long userId) {
        Wallet wallet = walletRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("المحفظة غير موجودة للمستخدم رقم: " + userId));
        return walletTransactionRepository.findByWalletIdOrderByCreatedAtDesc(wallet.getId())
                .stream()
                .map(walletMapper::toTransactionResponse)
                .toList();
    }

    /**
     * التحقق مما إذا كان لدى المستخدم حجز تأمين نشط في مزاد معين
     */
    @Transactional(readOnly = true)
    public boolean hasActiveDeposit(Long userId, Long auctionId) {
        return depositHoldRepository.existsByUserIdAndAuctionIdAndStatus(userId, auctionId, HoldStatus.HELD);
    }

    /**
     * جلب تفاصيل حجز التأمين لمستخدم في مزاد
     */
    @Transactional(readOnly = true)
    public DepositHoldResponse getDepositHold(Long userId, Long auctionId) {
        DepositHold hold = depositHoldRepository.findByUserIdAndAuctionId(userId, auctionId)
                .orElseThrow(() -> new ResourceNotFoundException("لا يوجد سجل حجز تأمين للمستخدم والمزاد المحددين"));
        return walletMapper.toDepositHoldResponse(hold);
    }

    /**
     * إنشاء محفظة لمستخدم في حال عدم وجودها مسبقاً
     */
    private Wallet createWalletForUser(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("المستخدم غير موجود برقم: " + userId));

        Wallet wallet = Wallet.builder()
                .user(user)
                .availableBalance(BigDecimal.ZERO)
                .heldBalance(BigDecimal.ZERO)
                .build();
        return walletRepository.save(wallet);
    }
}
