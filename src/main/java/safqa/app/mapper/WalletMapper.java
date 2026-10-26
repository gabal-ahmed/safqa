package safqa.app.mapper;

import org.springframework.stereotype.Component;
import safqa.app.dto.DepositHoldResponse;
import safqa.app.dto.WalletResponse;
import safqa.app.dto.WalletTransactionResponse;
import safqa.app.model.DepositHold;
import safqa.app.model.Wallet;
import safqa.app.model.WalletTransaction;

@Component
public class WalletMapper {

    public WalletResponse toResponse(Wallet wallet) {
        if (wallet == null) {
            return null;
        }

        return WalletResponse.builder()
                .id(wallet.getId())
                .userId(wallet.getUser() != null ? wallet.getUser().getId() : null)
                .ownerName(wallet.getUser() != null ? wallet.getUser().getFullName() : null)
                .availableBalance(wallet.getAvailableBalance())
                .heldBalance(wallet.getHeldBalance())
                .build();
    }

    public WalletTransactionResponse toTransactionResponse(WalletTransaction transaction) {
        if (transaction == null) {
            return null;
        }

        return WalletTransactionResponse.builder()
                .id(transaction.getId())
                .type(transaction.getType())
                .amount(transaction.getAmount())
                .referenceId(transaction.getReferenceId())
                .description(transaction.getDescription())
                .createdAt(transaction.getCreatedAt())
                .build();
    }

    public DepositHoldResponse toDepositHoldResponse(DepositHold hold) {
        if (hold == null) {
            return null;
        }

        return DepositHoldResponse.builder()
                .id(hold.getId())
                .userId(hold.getUser() != null ? hold.getUser().getId() : null)
                .auctionId(hold.getAuction() != null ? hold.getAuction().getId() : null)
                .amount(hold.getAmount())
                .status(hold.getStatus())
                .createdAt(hold.getCreatedAt())
                .build();
    }
}
