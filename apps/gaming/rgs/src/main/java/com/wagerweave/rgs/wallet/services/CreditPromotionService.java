package com.wagerweave.rgs.wallet.services;

import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.wallet.api.PromotionGrants;
import io.grpc.Status;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class CreditPromotionService implements PromotionGrants {

    private static final int PAGE_SIZE = 25;

    private static final String GRANTS = """
            SELECT g.id, p.external_reference AS player_reference, g.game_key AS game, g.label, g.amount_minor,
                   e.balance_after_minor::text AS balance_after_minor, g.created_by, g.created_at
            FROM rgs.promotion_grants g
            JOIN rgs.players p ON p.operator_id = g.operator_id AND p.id = g.player_id
            JOIN sandbox_wallet.entries e ON e.operator_id = g.operator_id AND e.reference = 'promotion:' || g.id
            WHERE g.operator_id = :operator
            """;

    private final JdbcClient db;

    private final SandboxWalletService wallet;

    private final OperatorAudit audit;

    CreditPromotionService(JdbcClient db, SandboxWalletService wallet, OperatorAudit audit) {
        this.db = db;
        this.wallet = wallet;
        this.audit = audit;
    }

    @Override
    public Page list(UUID operator, String game, String playerReference, UUID before) {
        List<Grant> grants = db.sql(GRANTS + """
                AND (:game = '' OR g.game_key = :game)
                AND (:playerReference = '' OR p.external_reference = :playerReference)
                AND (CAST(:before AS uuid) IS NULL OR (g.created_at, g.id) < (
                    SELECT anchor.created_at, anchor.id FROM rgs.promotion_grants anchor
                    WHERE anchor.operator_id = :operator AND anchor.id = :before
                      AND (:game = '' OR anchor.game_key = :game)
                      AND (:playerReference = '' OR anchor.player_id = p.id)))
                ORDER BY g.created_at DESC, g.id DESC LIMIT :limit
                """)
            .param("operator", operator)
            .param("game", game)
            .param("playerReference", playerReference)
            .param("before", before)
            .param("limit", PAGE_SIZE + 1)
            .query(Grant.class)
            .list();
        return grants.size() <= PAGE_SIZE ? new Page(grants, null)
                : new Page(grants.subList(0, PAGE_SIZE), grants.get(PAGE_SIZE - 1).id());
    }

    @Override
    @Transactional
    public Grant credit(UUID operator, Credit credit, String staff) {
        String label = credit.label() == null ? "" : credit.label().strip();
        String game = credit.game() == null || credit.game().isEmpty() ? null : credit.game();
        String reference = credit.playerReference();
        if (credit.id() == null || reference == null || reference.isBlank()
                || reference.getBytes(StandardCharsets.UTF_8).length > 128 || !reference.equals(reference.strip())
                || reference.codePoints().anyMatch(Character::isISOControl) || label.isEmpty()
                || label.getBytes(StandardCharsets.UTF_8).length > 100 || label.indexOf(0) >= 0
                || credit.amountMinor() < 1 || credit.amountMinor() > 10_000_000) {
            throw Status.INVALID_ARGUMENT.withDescription("Provide a player, promotion name and valid credit amount.")
                .asRuntimeException();
        }
        boolean seamless = db.sql("SELECT seamless_wallet FROM rgs.operators WHERE id = ?")
            .param(operator)
            .query(Boolean.class)
            .optional()
            .orElseThrow(() -> Status.NOT_FOUND.withDescription("Operator not found.").asRuntimeException());
        if (seamless) {
            throw Status.FAILED_PRECONDITION.withDescription("Credit grants require an RGS sandbox wallet.")
                .asRuntimeException();
        }
        if (game != null && !db.sql("SELECT EXISTS (SELECT 1 FROM rgs.games WHERE key = ?)")
            .param(game)
            .query(Boolean.class)
            .single()) {
            throw Status.INVALID_ARGUMENT.withDescription("Choose a playable game.").asRuntimeException();
        }
        UUID player = db.sql("""
                SELECT p.id FROM rgs.players p
                JOIN sandbox_wallet.accounts a ON a.operator_id = p.operator_id AND a.player_id = p.id
                WHERE p.operator_id = ? AND p.external_reference = ?
                """)
            .params(operator, reference)
            .query(UUID.class)
            .optional()
            .orElseThrow(() -> Status.NOT_FOUND
                .withDescription("Player wallet not found. Launch a game for this player first.")
                .asRuntimeException());
        int written = db.sql("""
                INSERT INTO rgs.promotion_grants (id, operator_id, player_id, game_key, label, amount_minor, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING
                """).params(credit.id(), operator, player, game, label, credit.amountMinor(), staff).update();
        if (written == 1) {
            wallet.promotionalCredit(operator, player, credit.id(), credit.amountMinor());
            audit.record(operator, "promotion.credited", credit.id(), Map.of("playerReference", reference, "game",
                    game == null ? "" : game, "label", label, "amountMinor", credit.amountMinor(), "staff", staff));
        }

        return db.sql(GRANTS + " AND g.id = :id")
            .param("operator", operator)
            .param("id", credit.id())
            .query(Grant.class)
            .optional()
            .filter(saved -> saved.playerReference().equals(reference) && Objects.equals(saved.game(), game)
                    && saved.label().equals(label) && saved.amountMinor() == credit.amountMinor())
            .orElseThrow(() -> Status.ALREADY_EXISTS.withDescription("This grant ID belongs to another request.")
                .asRuntimeException());
    }

}
