package com.wagerweave.rgs;

import cards.v1.Cards;
import cards.v1.CardsEngineServiceGrpc;
import cards.v1.CardsServiceGrpc;
import io.grpc.ManagedChannel;
import io.grpc.Metadata;
import io.grpc.Server;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import io.grpc.netty.shaded.io.grpc.netty.NettyServerBuilder;
import io.grpc.stub.MetadataUtils;
import io.grpc.stub.StreamObserver;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import com.google.protobuf.util.JsonFormat;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import mines.v1.Mines;
import plinko.v1.Plinko.DropOptions;
import plinko.v1.Plinko.Risk;
import rgs.v1.Rgs.*;
import shell.v1.Shell;
import tumble.v1.Tumble;
import tumble.v1.Tumble.GameMode;
import tumble.v1.TumbleServiceGrpc;
import tumble.v1.TumbleSettlementServiceGrpc;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static rgs.v1.OperatorServiceGrpc.*;
import static rgs.v1.PlayerServiceGrpc.*;

class RgsIntegrationTests {

    private static final String SEAMLESS_TEST_OPERATOR_KEY = "test-only-seamless-operator-credential";

    @Test
    void demoRoundPassesThroughRgs() throws Exception {
        var result = Tumble.SpinResponse.newBuilder()
            .setSpinId("engine-round")
            .setBaseBet(2)
            .setBetCharged(200)
            .setTotalWin(12)
            .setMathVersion("test-profile")
            .setMathFingerprint("test-fingerprint")
            .setBonus(Tumble.BonusResult.newBuilder()
                .setTriggered(true)
                .addRounds(Tumble.FreeSpinRound.newBuilder().setTotalWin(12)))
            .build();
        var demo = new TumbleServiceGrpc.TumbleServiceImplBase() {
            @Override
            public void health(Tumble.HealthRequest request, StreamObserver<Tumble.HealthResponse> response) {
                reply(response, () -> Tumble.HealthResponse.newBuilder().setOk(true).setDemo(true).build());
            }

            @Override
            public void spin(Tumble.SpinRequest request, StreamObserver<Tumble.SpinResponse> response) {
                if (request.getBet() != 2 || request.getMode() != GameMode.GAME_MODE_FEATURE_BUY) {
                    response.onError(Status.INVALID_ARGUMENT.asRuntimeException());
                    return;
                }
                reply(response, () -> result);
            }
        };
        Server engine = NettyServerBuilder.forAddress(new InetSocketAddress("127.0.0.1", 0))
            .addService(demo)
            .build()
            .start();
        try (var rgs = new RgsTestSupport("demo", "", endpoint(engine), "")) {
            var request = Tumble.SpinRequest.newBuilder().setMode(GameMode.GAME_MODE_FEATURE_BUY).setBet(2).build();
            assertEquals(result, rgs.call(TumbleServiceGrpc.getSpinMethod(), null, request));
            assertCode(Status.Code.INVALID_ARGUMENT,
                    () -> rgs.call(TumbleServiceGrpc.getSpinMethod(), null, request.toBuilder().setBet(3).build()));
            engine.shutdownNow().awaitTermination(3, TimeUnit.SECONDS);
            assertEquals(200, rgs.status("/healthz"));
            assertEquals(503, rgs.status("/readyz"));
            assertCode(Status.Code.UNAVAILABLE, () -> rgs.call(TumbleServiceGrpc.getSpinMethod(), null, request));
        }
        finally {
            engine.shutdownNow();
        }
    }

    @Test
    void guestAndOperatorWagersShareAnEngineWithoutSharingWalletHistory() throws Exception {
        var sandbox = Sandbox.configured();
        var demoRequest = Tumble.SpinRequest.newBuilder().setBet(1).setMode(GameMode.GAME_MODE_NORMAL).build();
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            String operator = operator(JdbcClient.create(pool));
            try (var engine = RgsTestSupport.Engine.start(sandbox.engineBinary(), sandbox.databaseUrl(),
                    sandbox.engineToken(), true)) {
                try (var rgs = sandbox.startRgs(engine.endpoint())) {
                    assertCode(Status.Code.UNIMPLEMENTED,
                            () -> rgs.call(TumbleServiceGrpc.getSpinMethod(), null, demoRequest));
                }
                try (var rgs = new RgsTestSupport("sandbox", sandbox.databaseUrl(), engine.endpoint(),
                        sandbox.engineToken(), "--rgs.demo.enabled=true")) {
                    assertEquals(200, rgs.status("/readyz"));
                    publish(rgs, operator, List.of(GameMode.GAME_MODE_NORMAL));
                    var launched = launch(rgs, operator, "shared-engine-player");
                    String token = launched.getSessionToken();
                    assertCode(Status.Code.UNAUTHENTICATED, () -> spin(rgs, null, standardSpin()));

                    var demo = rgs.call(TumbleServiceGrpc.getSpinMethod(), null, demoRequest);
                    assertEquals(demoRequest.getBet(), demo.getBetCharged());
                    assertEquals(launched.getSession().getBalanceMinor(),
                            session(rgs, token).getSession().getBalanceMinor());
                    assertEquals(0, rgs.call(getListRoundsMethod(), token, ListRoundsRequest.getDefaultInstance())
                        .getRoundsCount());

                    var round = spin(rgs, token, standardSpin());
                    String id = round.getSummary().getId();
                    if (round.getSummary().getStatus() == RoundStatus.ROUND_STATUS_PENDING) {
                        round = awaitSettlement(rgs, token, GetRoundRequest.newBuilder().setRoundId(id).build());
                    }
                    assertEquals(RoundStatus.ROUND_STATUS_SETTLED, round.getSummary().getStatus());
                    assertEquals(demo.getMathFingerprint(), round.getPlayback().getMathFingerprint());
                    long payout = round.getSummary().getPayoutMinor();
                    assertEquals(launched.getSession().getBalanceMinor() - 100 + payout, round.getBalanceAfterMinor());
                    assertWalletEntries(rgs, operator, id, payout > 0 ? List.of("debit", "credit") : List.of("debit"));
                }
            }
        }
    }

    @Test
    void sandboxSessionsAndAuditStayScopedToTheOperator() throws Exception {
        var sandbox = Sandbox.configured();
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            var jdbc = JdbcClient.create(pool);
            String operator = operator(jdbc);
            String otherOperator = operator(jdbc);
            try (var engine = sandbox.startEngine(); var rgs = sandbox.startRgs(engine.endpoint())) {
                publish(rgs, operator, List.of(GameMode.GAME_MODE_NORMAL));
                publish(rgs, otherOperator, List.of(GameMode.GAME_MODE_NORMAL));
                String first = launch(rgs, operator, "player-a").getSessionToken();
                String second = launch(rgs, operator, "player-a").getSessionToken();
                String other = launch(rgs, otherOperator, "player-a").getSessionToken();
                var pendingLaunch = issueLaunch(rgs, operator, "player-a");

                assertCode(Status.Code.UNAUTHENTICATED,
                        () -> rgs.call(getListOffersMethod(), first, ListOffersRequest.getDefaultInstance()));
                assertCode(Status.Code.UNAUTHENTICATED, () -> session(rgs, operator));
                rgs.call(getEndSessionMethod(), first, EndSessionRequest.getDefaultInstance());
                assertCode(Status.Code.UNAUTHENTICATED, () -> session(rgs, first));
                assertTrue(session(rgs, second).hasSession());
                assertCode(Status.Code.ALREADY_EXISTS, () -> rotate(rgs, operator, otherOperator));
                String replacement = Tokens.issue();
                rotate(rgs, operator, replacement);
                assertCode(Status.Code.UNAUTHENTICATED,
                        () -> rgs.call(getListOffersMethod(), operator, ListOffersRequest.getDefaultInstance()));

                var revoked = rgs.call(getRevokePlayerSessionsMethod(), replacement,
                        RevokePlayerSessionsRequest.newBuilder().setPlayerReference("player-a").build());
                assertEquals(2, revoked.getRevokedCount());
                assertCode(Status.Code.UNAUTHENTICATED, () -> session(rgs, second));
                assertCode(Status.Code.UNAUTHENTICATED, () -> redeem(rgs, pendingLaunch));
                assertTrue(session(rgs, other).hasSession());

                var page = rgs.call(getListOperatorEventsMethod(), replacement,
                        ListOperatorEventsRequest.newBuilder().setLimit(1).build());
                assertEquals(1, page.getEventsCount());
                assertEquals("player.sessions_revoked", page.getEvents(0).getAction());
                assertEquals(page.getEvents(0).getId(), page.getNextBeforeEventId());
                var older = rgs.call(getListOperatorEventsMethod(), replacement,
                        ListOperatorEventsRequest.newBuilder().setBeforeEventId(page.getNextBeforeEventId()).build());
                assertEquals(List.of("operator.credential_rotated", "offer.published"),
                        older.getEventsList().stream().map(OperatorEvent::getAction).toList());
                assertEquals(0, older.getEvents(0).getDetails().getFieldsCount());
                var otherAudit = rgs.call(getListOperatorEventsMethod(), otherOperator,
                        ListOperatorEventsRequest.getDefaultInstance());
                assertEquals(List.of("offer.published"),
                        otherAudit.getEventsList().stream().map(OperatorEvent::getAction).toList());
            }
        }
    }

    @Test
    void sandboxRecoversCommittedOutcomeAndVoidsAnUnresolvedRound() throws Exception {
        var sandbox = Sandbox.configured();
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            SandboxDatabaseSetup.migrate(pool);
            var jdbc = JdbcClient.create(pool);
            String operator = operator(jdbc);
            String otherOperator = operator(jdbc);
            var request = SpinRequest.newBuilder()
                .setRequestId(UUID.randomUUID().toString())
                .setBaseBetMinor(100)
                .setMode(GameMode.GAME_MODE_FEATURE_BUY)
                .build();
            String session;
            String roundId;
            Tumble.RoundResolution committed;
            try (var engine = sandbox.startEngine();
                    var proxy = new EngineFault(engine.endpoint(), sandbox.engineToken(), true);
                    var rgs = sandbox.startRgs(proxy.endpoint())) {
                var offer = publish(rgs, operator, List.of(GameMode.GAME_MODE_NORMAL, GameMode.GAME_MODE_DOUBLE_CHANCE,
                        GameMode.GAME_MODE_FEATURE_BUY));
                assertEquals(1, offer.getRevision());
                assertTrue(offer.getEnabled());
                assertTrue(offer.getWagersList()
                    .stream()
                    .anyMatch(wager -> wager.getBaseBetMinor() == 50
                            && wager.getMode() == GameMode.GAME_MODE_DOUBLE_CHANCE && wager.getWagerMinor() == 63));
                var launch = launch(rgs, operator, "player-a");
                assertEquals(1_000_000, launch.getSession().getBalanceMinor());
                assertEquals("blossom-bounty", launch.getSession().getOffer().getSkin());
                session = launch.getSessionToken();
                try (var threads = Executors.newVirtualThreadPerTaskExecutor()) {
                    var first = threads.submit(() -> spin(rgs, session, request));
                    var second = threads.submit(() -> spin(rgs, session, request));
                    var accepted = first.get();
                    var duplicate = second.get();
                    assertEquals(accepted, duplicate);
                    assertEquals(RoundStatus.ROUND_STATUS_PENDING, accepted.getSummary().getStatus());
                    assertEquals(990_000, accepted.getBalanceAfterMinor());
                    roundId = accepted.getSummary().getId();
                }
                committed = proxy.committed;
                assertNotNull(committed);
                assertTrue(committed.getPlayback().getBonus().getAwardedSpins() >= 10);
            }

            try (var engine = sandbox.startEngine()) {
                Round settled;
                String reissued;
                var roundRequest = GetRoundRequest.newBuilder().setRoundId(roundId).build();
                var detailRequest = GetOperatorRoundRequest.newBuilder().setRoundId(roundId).build();
                try (var rgs = sandbox.startRgs(engine.endpoint())) {
                    settled = awaitSettlement(rgs, session, roundRequest);
                    assertEquals(committed.getPlayback(), settled.getPlayback());
                    assertEquals(990_000 + committed.getPayoutMinor(), settled.getBalanceAfterMinor());
                    var relaunched = launch(rgs, operator, "player-a");
                    reissued = relaunched.getSessionToken();
                    assertEquals(settled.getBalanceAfterMinor(), relaunched.getSession().getBalanceMinor());
                    assertEquals(settled, spin(rgs, reissued, request));
                    assertCode(Status.Code.ALREADY_EXISTS,
                            () -> spin(rgs, reissued, request.toBuilder().setBaseBetMinor(50).build()));
                    var entries = rgs.call(getGetOperatorRoundMethod(), operator, detailRequest).getWalletEntriesList();
                    assertEquals(List.of("debit", "credit"), entries.stream().map(WalletEntry::getKind).toList());
                    assertEquals(-10_000, entries.get(0).getAmountMinor());
                    assertEquals(committed.getPayoutMinor(), entries.get(1).getAmountMinor());
                    String stranger = launch(rgs, operator, "player-b").getSessionToken();
                    assertCode(Status.Code.NOT_FOUND, () -> rgs.call(getGetRoundMethod(), stranger, roundRequest));
                    assertCode(Status.Code.NOT_FOUND,
                            () -> rgs.call(getGetOperatorRoundMethod(), otherOperator, detailRequest));
                    enableOffer(rgs, operator, false);
                    assertCode(Status.Code.FAILED_PRECONDITION, () -> spin(rgs, reissued, standardSpin()));
                    enableOffer(rgs, operator, true);
                }
                try (var proxy = new EngineFault(engine.endpoint(), sandbox.engineToken(), false);
                        var rgs = sandbox.startRgs(proxy.endpoint())) {
                    var pending = spin(rgs, reissued, standardSpin());
                    assertEquals(RoundStatus.ROUND_STATUS_PENDING, pending.getSummary().getStatus());
                    String voidId = pending.getSummary().getId();
                    var voidRequest = VoidRoundRequest.newBuilder()
                        .setRoundId(voidId)
                        .setReason("sandbox engine timeout")
                        .build();
                    for (int attempt = 0; attempt < 2; attempt++) {
                        var voided = rgs.call(getVoidRoundMethod(), operator, voidRequest).getRound();
                        assertEquals(RoundStatus.ROUND_STATUS_VOIDED, voided.getSummary().getStatus());
                        assertEquals(settled.getBalanceAfterMinor(), voided.getBalanceAfterMinor());
                    }
                    var detail = rgs.call(getGetOperatorRoundMethod(), operator,
                            detailRequest.toBuilder().setRoundId(voidId).build());
                    assertEquals(List.of("debit", "rollback"),
                            detail.getWalletEntriesList().stream().map(WalletEntry::getKind).toList());
                    var page = rgs.call(getListRoundsMethod(), reissued,
                            ListRoundsRequest.newBuilder().setLimit(1).build());
                    assertEquals(List.of(voidId), page.getRoundsList().stream().map(RoundSummary::getId).toList());
                    assertEquals(voidId, page.getNextBeforeRoundId());
                    var older = rgs.call(getListRoundsMethod(), reissued,
                            ListRoundsRequest.newBuilder().setBeforeRoundId(voidId).build());
                    assertEquals(List.of(roundId), older.getRoundsList().stream().map(RoundSummary::getId).toList());
                    assertTrue(older.getNextBeforeRoundId().isEmpty());
                }
            }
        }
    }

    @Test
    void seamlessWalletRecoversLostDebitPayoutAndRefundResponses() throws Exception {
        var sandbox = Sandbox.configured();
        String stubJar = System.getenv("RGS_TEST_MOCK_OPERATOR_JAR");
        assumeTrue(stubJar != null && !stubJar.isBlank(), "Set RGS_TEST_MOCK_OPERATOR_JAR to the mock operator jar");
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            var jdbc = JdbcClient.create(pool);
            String operator = SEAMLESS_TEST_OPERATOR_KEY;
            SandboxDatabaseSetup.bootstrapSeamlessOperator(jdbc, operator);
            String reference = "Test/José + #" + UUID.randomUUID();
            var wager = standardSpin().toBuilder().setMode(GameMode.GAME_MODE_FEATURE_BUY).build();
            try (var wallet = RgsTestSupport.MockWallet.start(stubJar); var engine = sandbox.startEngine()) {
                String session;
                String roundId;
                try (var rgs = sandbox.startRgs(engine.endpoint(), wallet)) {
                    publish(rgs, operator, List.of(GameMode.GAME_MODE_NORMAL, GameMode.GAME_MODE_FEATURE_BUY));
                    var launch = launch(rgs, operator, reference);
                    session = launch.getSessionToken();
                    assertEquals(1_000_000, launch.getSession().getBalanceMinor());
                    var pending = spin(rgs, session, wager);
                    roundId = pending.getSummary().getId();
                    assertEquals(RoundStatus.ROUND_STATUS_PENDING, pending.getSummary().getStatus());
                    assertFalse(pending.hasBalanceAfterMinor());
                    assertEquals(990_000, wallet.balance(reference));
                    assertEquals(0, jdbc.sql("""
                            SELECT count(*) FROM tumble_engine.round_resolutions WHERE round_id = ?
                            """).param(UUID.fromString(roundId)).query(Long.class).single());
                }

                Round settled;
                try (var rgs = sandbox.startRgs(engine.endpoint(), wallet)) {
                    retryNow(jdbc, roundId);
                    spin(rgs, session, wager);
                    awaitWalletOperation(jdbc, roundId, "credit");
                    retryNow(jdbc, roundId);
                    settled = awaitSettlement(rgs, session, GetRoundRequest.newBuilder().setRoundId(roundId).build());
                    assertEquals(990_000 + settled.getSummary().getPayoutMinor(), settled.getBalanceAfterMinor());
                    assertEquals(settled.getBalanceAfterMinor(), wallet.balance(reference));
                    assertEquals(settled.getBalanceAfterMinor(), session(rgs, session).getSession().getBalanceMinor());
                    assertEquals(settled, spin(rgs, session, wager));
                    assertWalletEntries(rgs, operator, roundId, List.of("debit", "credit"));
                }

                try (var proxy = new EngineFault(engine.endpoint(), sandbox.engineToken(), false);
                        var rgs = sandbox.startRgs(proxy.endpoint(), wallet)) {
                    var request = standardSpin();
                    String voidId = spin(rgs, session, request).getSummary().getId();
                    retryNow(jdbc, voidId);
                    spin(rgs, session, request);
                    awaitWalletOperation(jdbc, voidId, "debit");
                    // Wait for the round update as the recovery worker may own the
                    // attempt.
                    var detailRequest = GetRoundRequest.newBuilder().setRoundId(voidId).build();
                    long deadline = System.nanoTime() + Duration.ofSeconds(5).toNanos();
                    while (!rgs.call(getGetRoundMethod(), session, detailRequest).getRound().hasBalanceAfterMinor()) {
                        assertTrue(System.nanoTime() < deadline, "Debit was not confirmed");
                        Thread.sleep(50);
                    }
                    var voidRequest = VoidRoundRequest.newBuilder().setRoundId(voidId).setReason("test refund").build();
                    assertCode(Status.Code.UNAVAILABLE, () -> rgs.call(getVoidRoundMethod(), operator, voidRequest));
                    assertEquals(settled.getBalanceAfterMinor(), wallet.balance(reference));
                    var voided = rgs.call(getVoidRoundMethod(), operator, voidRequest).getRound();
                    assertEquals(RoundStatus.ROUND_STATUS_VOIDED, voided.getSummary().getStatus());
                    assertEquals(settled.getBalanceAfterMinor(), voided.getBalanceAfterMinor());
                    assertWalletEntries(rgs, operator, voidId, List.of("debit", "rollback"));
                }
                assertEquals(0, jdbc.sql("""
                        SELECT count(*) FROM sandbox_wallet.accounts a
                        JOIN rgs.operators o ON o.id = a.operator_id WHERE o.seamless_wallet
                        """).query(Long.class).single());
            }
        }
    }

    @Test
    void plinkoRecoversAnAppliedCreditWithAMismatchedAcknowledgement() throws Exception {
        var sandbox = Sandbox.configured();
        String binary = System.getenv("RGS_TEST_PLINKO_ENGINE_BINARY");
        String stubJar = System.getenv("RGS_TEST_MOCK_OPERATOR_JAR");
        assumeTrue(binary != null && !binary.isBlank() && stubJar != null && !stubJar.isBlank(),
                "Set RGS_TEST_PLINKO_ENGINE_BINARY and RGS_TEST_MOCK_OPERATOR_JAR for Plinko wallet recovery");
        String engineToken = Tokens.issue();
        String operationsToken = Tokens.issue();
        String credential = SEAMLESS_TEST_OPERATOR_KEY;
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            var jdbc = JdbcClient.create(pool);
            SandboxDatabaseSetup.bootstrapSeamlessOperator(jdbc, credential);
            UUID operatorId = operatorId(jdbc, credential);
            String otherCredential = operator(jdbc);
            UUID otherOperatorId = operatorId(jdbc, otherCredential);
            try (var tumble = sandbox.startEngine();
                    var plinko = RgsTestSupport.Engine.startPlinko(binary, sandbox.databaseUrl(), engineToken);
                    var wallet = RgsTestSupport.MockWallet.start(stubJar, false);
                    var fault = new RgsTestSupport.CreditReplyFault(wallet)) {
                var options = new String[] { "--PLINKO_ENGINE_URL=" + plinko.endpoint(),
                        "--PLINKO_ENGINE_TOKEN=" + engineToken, "--RGS_SEAMLESS_WALLET_URL=" + fault.endpoint(),
                        "--RGS_SEAMLESS_WALLET_TOKEN=" + wallet.token(), "--rgs.operations.enabled=true",
                        "--BACKOFFICE_RGS_TOKEN=" + operationsToken };
                var offer = PublishOfferRequest.newBuilder()
                    .setGame("plinko")
                    .setSkin("plinko")
                    .setKey("plinko-recovery")
                    .setTitle("Plinko recovery")
                    .addBaseBetsMinor(100)
                    .addModes(GameMode.GAME_MODE_NORMAL)
                    .build();
                String player = "plinko-recovery-" + UUID.randomUUID();
                var launch = LaunchRequest.newBuilder().setOfferKey(offer.getKey()).setPlayerReference(player).build();
                var wager = standardSpin();
                var http = HttpClient.newHttpClient();
                String session;
                String roundId;
                long opening;
                long payout;
                try (var rgs = new RgsTestSupport("sandbox", sandbox.databaseUrl(), tumble.endpoint(),
                        sandbox.engineToken(), options)) {
                    rgs.call(getPublishOfferMethod(), otherCredential, offer);
                    redeem(rgs, rgs.call(getLaunchMethod(), otherCredential, launch));
                    rgs.call(getPublishOfferMethod(), credential, offer);
                    var launched = redeem(rgs, rgs.call(getLaunchMethod(), credential, launch));
                    session = launched.getSessionToken();
                    opening = launched.getSession().getBalanceMinor();

                    var pending = spin(rgs, session, wager);
                    roundId = pending.getSummary().getId();
                    assertEquals(RoundStatus.ROUND_STATUS_PENDING, pending.getSummary().getStatus());
                    assertTrue(fault.awaitCreditReply(), "Mock wallet did not acknowledge the credit");
                    assertFalse(rgs
                        .call(getGetRoundMethod(), session, GetRoundRequest.newBuilder().setRoundId(roundId).build())
                        .getRound()
                        .hasPlinkoPlayback());
                    assertWalletEntries(rgs, credential, roundId, List.of("debit"));

                    String filter = "roundId=" + roundId + "&playerReference=" + player;
                    var rows = walletJournal(http, rgs, operationsToken, operatorId, filter);
                    assertEquals(2, rows.size());
                    var credit = rows.valueStream()
                        .filter(row -> row.get("reference").asString().equals(roundId + ":credit"))
                        .findFirst()
                        .orElseThrow();
                    assertEquals("pending", credit.get("state").asString());
                    assertTrue(credit.get("balanceAfterMinor").isNull());
                    payout = credit.get("amountMinor").asLong();
                    assertTrue(payout > 0);
                    assertEquals(opening - wager.getBaseBetMinor() + payout, wallet.balance(player));
                    assertEquals(1,
                            walletJournal(http, rgs, operationsToken, otherOperatorId, "playerReference=" + player)
                                .size());
                    assertTrue(walletJournal(http, rgs, operationsToken, otherOperatorId, filter).isEmpty());
                }

                fault.restoreCreditReplies();
                try (var rgs = new RgsTestSupport("sandbox", sandbox.databaseUrl(), tumble.endpoint(),
                        sandbox.engineToken(), options)) {
                    retryNow(jdbc, roundId);
                    var round = awaitSettlement(rgs, session, GetRoundRequest.newBuilder().setRoundId(roundId).build());
                    long expectedBalance = opening - wager.getBaseBetMinor() + payout;
                    assertEquals(payout, round.getPlinkoPlayback().getPayoutMinor());
                    assertEquals(expectedBalance, round.getBalanceAfterMinor());
                    assertEquals(expectedBalance, wallet.balance(player));
                    assertEquals(round, spin(rgs, session, wager));
                    assertWalletEntries(rgs, credential, roundId, List.of("debit", "credit"));
                    var references = fault.creditReferences();
                    assertTrue(references.size() >= 2, "Credit was never retried");
                    assertTrue(references.stream().allMatch(reference -> reference.equals(roundId + ":credit")));

                    var rows = walletJournal(http, rgs, operationsToken, operatorId, "roundId=" + roundId);
                    assertEquals(2, rows.size());
                    assertTrue(rows.valueStream().allMatch(row -> row.get("state").asString().equals("applied")));
                    var next = spin(rgs, session, standardSpin());
                    var outside = awaitSettlement(rgs, session,
                            GetRoundRequest.newBuilder().setRoundId(next.getSummary().getId()).build());
                    String cursor = outside.getSummary().getId() + ":credit";
                    assertTrue(walletJournal(http, rgs, operationsToken, operatorId,
                            "roundId=" + roundId + "&before=" + cursor)
                        .isEmpty());
                }
            }
        }
    }

    @Test
    void shellRecoversBothBallModesWithoutExposingTheDrawOrPayingTwice() throws Exception {
        var sandbox = Sandbox.configured();
        String binary = System.getenv("RGS_TEST_SHELL_ENGINE_BINARY");
        String stubJar = System.getenv("RGS_TEST_MOCK_OPERATOR_JAR");
        assumeTrue(binary != null && !binary.isBlank() && stubJar != null && !stubJar.isBlank(),
                "Set RGS_TEST_SHELL_ENGINE_BINARY and RGS_TEST_MOCK_OPERATOR_JAR for Shell settlement");
        String engineToken = Tokens.issue();
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            var jdbc = JdbcClient.create(pool);
            String operator = SEAMLESS_TEST_OPERATOR_KEY;
            SandboxDatabaseSetup.bootstrapSeamlessOperator(jdbc, operator);
            try (var tumble = sandbox.startEngine();
                    var shell = RgsTestSupport.Engine.startShell(binary, engineToken);
                    var wallet = RgsTestSupport.MockWallet.start(stubJar);
                    var rgs = new RgsTestSupport("sandbox", sandbox.databaseUrl(), tumble.endpoint(),
                            sandbox.engineToken(), "--SHELL_ENGINE_URL=" + shell.endpoint(),
                            "--SHELL_ENGINE_TOKEN=" + engineToken, "--RGS_SEAMLESS_WALLET_URL=" + wallet.endpoint(),
                            "--RGS_SEAMLESS_WALLET_TOKEN=" + wallet.token())) {
                var offer = rgs
                    .call(getPublishOfferMethod(), operator,
                            PublishOfferRequest.newBuilder()
                                .setKey("shell")
                                .setTitle("Shell")
                                .setGame("shell")
                                .setSkin("shell")
                                .addBaseBetsMinor(100)
                                .addModes(GameMode.GAME_MODE_NORMAL)
                                .build())
                    .getOffer();
                assertEquals("shell-96-v1", offer.getMathVersion());
                for (int count : List.of(1, 2)) {
                    String reference = "shell-" + UUID.randomUUID();
                    var launch = LaunchRequest.newBuilder().setOfferKey("shell").setPlayerReference(reference).build();
                    var launched = redeem(rgs, rgs.call(getLaunchMethod(), operator, launch));
                    String initial = launched.getSessionToken();
                    long openingBalance = launched.getSession().getBalanceMinor();
                    assertCode(Status.Code.INVALID_ARGUMENT, () -> spin(rgs, initial, standardSpin()));
                    var wager = standardSpin().toBuilder().setShellBallCount(count).build();
                    var pending = spin(rgs, initial, wager);
                    String id = pending.getSummary().getId();
                    assertEquals(RoundStatus.ROUND_STATUS_PENDING, pending.getSummary().getStatus());
                    assertFalse(pending.hasBalanceAfterMinor());
                    assertFalse(pending.getShellCanPick());
                    assertFalse(pending.hasShellPlayback());
                    assertEquals(openingBalance - 100, wallet.balance(reference));
                    assertCode(Status.Code.ALREADY_EXISTS,
                            () -> spin(rgs, initial, wager.toBuilder().setShellBallCount(3 - count).build()));
                    retryNow(jdbc, id);
                    spin(rgs, initial, wager);
                    var lookup = GetRoundRequest.newBuilder().setRoundId(id).build();
                    long deadline = System.nanoTime() + Duration.ofSeconds(5).toNanos();
                    while (!rgs.call(getGetRoundMethod(), initial, lookup).getRound().getShellCanPick()) {
                        assertTrue(System.nanoTime() < deadline, "Shell draw was not stored");
                        Thread.sleep(50);
                    }

                    var resumed = redeem(rgs, rgs.call(getLaunchMethod(), operator, launch));
                    assertEquals(id, resumed.getSession().getPendingRound().getId());
                    assertEquals(count, resumed.getSession().getPendingRound().getShellBallCount());
                    var opening = rgs.call(getGetRoundMethod(), resumed.getSessionToken(), lookup).getRound();
                    assertTrue(opening.getShellCanPick());
                    assertFalse(opening.hasShellPlayback());
                    var staff = GetOperatorRoundRequest.newBuilder().setRoundId(id).build();
                    assertFalse(rgs.call(getGetOperatorRoundMethod(), operator, staff).getRound().hasShellPlayback());

                    byte[] privateDraw = jdbc.sql("SELECT shell_state FROM rgs.rounds WHERE id = ?")
                        .param(UUID.fromString(id))
                        .query(byte[].class)
                        .single();
                    var balls = Shell.State.parseFrom(privateDraw).getBallCupsList();
                    assertEquals(count, balls.size());
                    int cup = balls.getFirst();
                    var pick = MoveShellRequest.newBuilder().setRoundId(id).setCup(cup).build();
                    String session = resumed.getSessionToken();
                    assertCode(Status.Code.INVALID_ARGUMENT,
                            () -> rgs.call(getMoveShellMethod(), session, pick.toBuilder().clearCup().build()));
                    var picked = rgs.call(getMoveShellMethod(), session, pick).getRound();
                    assertEquals(RoundStatus.ROUND_STATUS_PENDING, picked.getSummary().getStatus());
                    assertFalse(picked.getShellCanPick());
                    assertFalse(picked.hasShellPlayback());
                    awaitWalletOperation(jdbc, id, "credit");
                    retryNow(jdbc, id);

                    rgs.call(getMoveShellMethod(), session, pick);
                    var settled = awaitSettlement(rgs, session, lookup);
                    long payout = count == 1 ? 288 : 144;
                    assertEquals(payout, settled.getSummary().getPayoutMinor());
                    assertEquals(payout, settled.getShellPlayback().getPayoutMinor());
                    assertEquals(cup, settled.getShellPlayback().getPickedCup());
                    assertEquals(balls, settled.getShellPlayback().getBallCupsList());
                    assertEquals(openingBalance - 100 + payout, settled.getBalanceAfterMinor());
                    assertEquals(settled.getBalanceAfterMinor(), wallet.balance(reference));
                    assertEquals(settled, spin(rgs, session, wager));
                    assertEquals(settled,
                            rgs.call(getMoveShellMethod(), session, pick.toBuilder().setCup((cup + 1) % 3).build())
                                .getRound());
                    assertEquals(settled, rgs.call(getGetOperatorRoundMethod(), operator, staff).getRound());
                    assertWalletEntries(rgs, operator, id, List.of("debit", "credit"));
                }
            }
        }
    }

    @Test
    void wheelPublishesAndSettlesOnceWithRecordedSectorPlayback() throws Exception {
        var sandbox = Sandbox.configured();
        String binary = System.getenv("RGS_TEST_WHEEL_ENGINE_BINARY");
        assumeTrue(binary != null && !binary.isBlank(), "Set RGS_TEST_WHEEL_ENGINE_BINARY to the Wheel engine");
        String engineToken = Tokens.issue();
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            var jdbc = JdbcClient.create(pool);
            String operator = operator(jdbc);
            try (var tumble = sandbox.startEngine();
                    var wheel = RgsTestSupport.Engine.startWheel(binary, sandbox.databaseUrl(), engineToken);
                    var rgs = new RgsTestSupport("sandbox", sandbox.databaseUrl(), tumble.endpoint(),
                            sandbox.engineToken(), "--WHEEL_ENGINE_URL=" + wheel.endpoint(),
                            "--WHEEL_ENGINE_TOKEN=" + engineToken)) {
                var publish = PublishOfferRequest.newBuilder()
                    .setGame("wheel")
                    .setSkin("wheel")
                    .setKey("wheel")
                    .setTitle("Star Wheel")
                    .addAllBaseBetsMinor(List.of(20L, 100L))
                    .addModes(GameMode.GAME_MODE_NORMAL)
                    .build();
                var offer = rgs.call(getPublishOfferMethod(), operator, publish).getOffer();
                var multipliers = offer.getWheelPaytable().getMultipliersHundredthsList();
                assertEquals("star-wheel-96-v3", offer.getWheelPaytable().getMathVersion());
                assertEquals(25, multipliers.size());
                assertEquals(2400, multipliers.stream().mapToInt(Integer::intValue).sum());
                assertEquals(6, multipliers.stream().filter(value -> value == 0).count());
                assertEquals(10, multipliers.stream().distinct().count());
                var issued = rgs.call(getLaunchMethod(), operator,
                        LaunchRequest.newBuilder().setOfferKey("wheel").setPlayerReference("wheel-player").build());
                var launched = redeem(rgs, issued);
                assertEquals(offer, launched.getSession().getOffer());
                String session = launched.getSessionToken();
                var request = standardSpin().toBuilder().setBaseBetMinor(20).build();
                var accepted = spin(rgs, session, request);
                String id = accepted.getSummary().getId();
                var lookup = GetRoundRequest.newBuilder().setRoundId(id).build();
                var round = accepted.getSummary().getStatus() == RoundStatus.ROUND_STATUS_PENDING
                        ? awaitSettlement(rgs, session, lookup) : accepted;
                assertEquals(RoundStatus.ROUND_STATUS_SETTLED, round.getSummary().getStatus());
                assertTrue(round.hasWheelPlayback());
                var outcome = round.getWheelPlayback();
                assertEquals(offer.getWheelPaytable(), outcome.getPaytable());
                assertEquals(id, outcome.getRoundId());
                assertEquals(20L, outcome.getBetMinor());
                long payout = 20L * multipliers.get(outcome.getSectorIndex()) / 100;
                assertEquals(payout, outcome.getPayoutMinor());
                assertEquals(payout, round.getSummary().getPayoutMinor());
                assertEquals(launched.getSession().getBalanceMinor() - 20 + payout, round.getBalanceAfterMinor());
                assertEquals(round, spin(rgs, session, request));
                assertEquals(round, rgs.call(getGetRoundMethod(), session, lookup).getRound());
                assertWalletEntries(rgs, operator, id, payout > 0 ? List.of("debit", "credit") : List.of("debit"));
                assertEquals(1L,
                        jdbc.sql("SELECT count(*) FROM wheel_engine.round_resolutions WHERE round_id = ?")
                            .param(UUID.fromString(id))
                            .query(Long.class)
                            .single());
                var other = rgs.call(getLaunchMethod(), operator,
                        LaunchRequest.newBuilder()
                            .setOfferKey("wheel")
                            .setPlayerReference("other-wheel-player")
                            .build());
                assertCode(Status.Code.NOT_FOUND,
                        () -> rgs.call(getGetRoundMethod(), redeem(rgs, other).getSessionToken(), lookup));
            }
        }
    }

    @Test
    void plinkoPublishesSettlesAndReplaysItsRecordedPath() throws Exception {
        var sandbox = Sandbox.configured();
        String binary = System.getenv("RGS_TEST_PLINKO_ENGINE_BINARY");
        assumeTrue(binary != null && !binary.isBlank(), "Set RGS_TEST_PLINKO_ENGINE_BINARY to the Plinko engine");
        String engineToken = Tokens.issue();
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            var jdbc = JdbcClient.create(pool);
            String operator = operator(jdbc);
            try (var tumble = sandbox.startEngine();
                    var plinko = RgsTestSupport.Engine.startPlinko(binary, sandbox.databaseUrl(), engineToken);
                    var rgs = new RgsTestSupport("sandbox", sandbox.databaseUrl(), tumble.endpoint(),
                            sandbox.engineToken(), "--PLINKO_ENGINE_URL=" + plinko.endpoint(),
                            "--PLINKO_ENGINE_TOKEN=" + engineToken)) {
                var publish = PublishOfferRequest.newBuilder()
                    .setGame("plinko")
                    .setSkin("plinko")
                    .setKey("plinko")
                    .setTitle("Plinko")
                    .addBaseBetsMinor(100)
                    .addBaseBetsMinor(200)
                    .addBaseBetsMinor(210)
                    .addModes(GameMode.GAME_MODE_NORMAL)
                    .build();
                var offer = rgs.call(getPublishOfferMethod(), operator, publish).getOffer();
                assertEquals(12, offer.getPlinkoBoard().getRows());
                var issued = rgs.call(getLaunchMethod(), operator,
                        LaunchRequest.newBuilder().setOfferKey("plinko").setPlayerReference("plinko-player").build());
                var launched = redeem(rgs, issued);
                assertEquals(offer, launched.getSession().getOffer());
                String session = launched.getSessionToken();
                var request = standardSpin();
                Round round = spin(rgs, session, request);
                String id = round.getSummary().getId();
                var lookup = GetRoundRequest.newBuilder().setRoundId(id).build();
                if (round.getSummary().getStatus() == RoundStatus.ROUND_STATUS_PENDING) {
                    round = awaitSettlement(rgs, session, lookup);
                }
                assertEquals(RoundStatus.ROUND_STATUS_SETTLED, round.getSummary().getStatus());
                assertEquals("plinko", round.getSummary().getGame());
                assertTrue(round.hasPlinkoPlayback());
                var drop = round.getPlinkoPlayback();
                assertEquals(drop.getBucket(), drop.getRightStepsList().stream().filter(Boolean::booleanValue).count());
                assertEquals(offer.getPlinkoBoard().getMultipliersHundredths(drop.getBucket()), drop.getPayoutMinor());
                assertEquals(999_900 + drop.getPayoutMinor(), round.getBalanceAfterMinor());
                assertEquals(round, spin(rgs, session, request));
                assertEquals(round, rgs.call(getGetRoundMethod(), session, lookup).getRound());
                assertWalletEntries(rgs, operator, id, List.of("debit", "credit"));
                var options = DropOptions.newBuilder().setRows(16).setRisk(Risk.RISK_HIGH).setBalls(10).build();
                var batchRequest = standardSpin().toBuilder().setBaseBetMinor(210).setPlinkoOptions(options).build();
                var offStep = batchRequest.toBuilder().setBaseBetMinor(205).build();
                assertCode(Status.Code.FAILED_PRECONDITION, () -> spin(rgs, session, offStep));
                var invalid = batchRequest.toBuilder().setPlinkoOptions(options.toBuilder().setBalls(3)).build();
                assertCode(Status.Code.INVALID_ARGUMENT, () -> spin(rgs, session, invalid));
                UUID cap = jdbc.sql("""
                        INSERT INTO rgs.wager_limits
                            (operator_id, game_key, max_wager_minor, blocked, reason, updated_by)
                        SELECT id, 'plinko', 1000, false, 'Batch cap', 'test'
                        FROM rgs.operators WHERE credential_digest = ? RETURNING id
                        """).param(Tokens.digest(operator)).query(UUID.class).single();
                assertCode(Status.Code.FAILED_PRECONDITION, () -> spin(rgs, session, batchRequest));
                jdbc.sql("UPDATE rgs.wager_limits SET enabled = false WHERE id = ?").param(cap).update();
                Round batch = spin(rgs, session, batchRequest);
                String batchId = batch.getSummary().getId();
                var batchLookup = GetRoundRequest.newBuilder().setRoundId(batchId).build();
                if (batch.getSummary().getStatus() == RoundStatus.ROUND_STATUS_PENDING) {
                    batch = awaitSettlement(rgs, session, batchLookup);
                }
                assertEquals(RoundStatus.ROUND_STATUS_SETTLED, batch.getSummary().getStatus());
                assertEquals(options, batch.getSummary().getPlinkoOptions());
                assertEquals(2100, batch.getSummary().getWagerMinor());
                var playback = batch.getPlinkoPlayback();
                assertEquals(10, playback.getBallsCount());
                long total = 0;
                for (var ball : playback.getBallsList()) {
                    assertEquals(16, ball.getRightStepsCount());
                    assertEquals(ball.getBucket(),
                            ball.getRightStepsList().stream().filter(Boolean::booleanValue).count());
                    long tenths = 21L * playback.getBoard().getMultipliersHundredths(ball.getBucket());
                    assertTrue(ball.getPayoutMinor() >= tenths / 10 && ball.getPayoutMinor() <= (tenths + 9) / 10);
                    total += ball.getPayoutMinor();
                }
                assertEquals(total, playback.getPayoutMinor());
                assertEquals(round.getBalanceAfterMinor() - 2100 + total, batch.getBalanceAfterMinor());
                assertEquals(batch, spin(rgs, session, batchRequest));
                assertEquals(batch, rgs.call(getGetRoundMethod(), session, batchLookup).getRound());
                assertWalletEntries(rgs, operator, batchId, List.of("debit", "credit"));
                var conflict = batchRequest.toBuilder().setPlinkoOptions(options.toBuilder().setBalls(2)).build();
                assertCode(Status.Code.ALREADY_EXISTS, () -> spin(rgs, session, conflict));

                publish(rgs, operator, List.of(GameMode.GAME_MODE_NORMAL));
                String tumbleSession = launch(rgs, operator, "plinko-player").getSessionToken();
                assertEquals(0, rgs.call(getListRoundsMethod(), tumbleSession, ListRoundsRequest.getDefaultInstance())
                    .getRoundsCount());
            }
        }
    }

    @Test
    void cardGamesPublishResumeAndSettleInSeparateEngines() throws Exception {
        var sandbox = Sandbox.configured();
        String blackjackBinary = System.getenv("RGS_TEST_BLACKJACK_ENGINE_BINARY");
        String hiloBinary = System.getenv("RGS_TEST_HILO_ENGINE_BINARY");
        assumeTrue(blackjackBinary != null && !blackjackBinary.isBlank() && hiloBinary != null && !hiloBinary.isBlank(),
                "Set RGS_TEST_BLACKJACK_ENGINE_BINARY and RGS_TEST_HILO_ENGINE_BINARY");
        String blackjackToken = Tokens.issue();
        String hiloToken = Tokens.issue();
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            String operator = operator(JdbcClient.create(pool));
            try (var tumble = RgsTestSupport.Engine.start(sandbox.engineBinary(), sandbox.databaseUrl(),
                    sandbox.engineToken(), true);
                    var blackjackEngine = RgsTestSupport.Engine.startCardGame(blackjackBinary, blackjackToken,
                            "BLACKJACK");
                    var hiloEngine = RgsTestSupport.Engine.startCardGame(hiloBinary, hiloToken, "HILO");
                    var rgs = new RgsTestSupport("sandbox", sandbox.databaseUrl(), tumble.endpoint(),
                            sandbox.engineToken(), "--BLACKJACK_ENGINE_URL=" + blackjackEngine.endpoint(),
                            "--BLACKJACK_ENGINE_TOKEN=" + blackjackToken, "--HILO_ENGINE_URL=" + hiloEngine.endpoint(),
                            "--HILO_ENGINE_TOKEN=" + hiloToken, "--rgs.demo.enabled=true")) {
                assertCardEngineScope(blackjackEngine, blackjackToken, hiloToken, Cards.Game.GAME_BLACKJACK,
                        Cards.Game.GAME_HILO);
                assertCardEngineScope(hiloEngine, hiloToken, blackjackToken, Cards.Game.GAME_HILO,
                        Cards.Game.GAME_BLACKJACK);
                for (String game : List.of("blackjack", "hilo")) {
                    boolean blackjack = game.equals("blackjack");
                    Cards.Game variant = blackjack ? Cards.Game.GAME_BLACKJACK : Cards.Game.GAME_HILO;
                    var wagers = Cards.BlackjackWagers.newBuilder()
                        .addBets(Cards.BlackjackBet.newBuilder().setSeat(5).setBetMinor(200))
                        .addBets(Cards.BlackjackBet.newBuilder().setSeat(1).setBetMinor(100))
                        .build();
                    long totalBet = blackjack ? 300 : 100;
                    var offer = rgs
                        .call(getPublishOfferMethod(), operator,
                                PublishOfferRequest.newBuilder()
                                    .setKey(game)
                                    .setGame(game)
                                    .setSkin(game)
                                    .setTitle(game)
                                    .addModes(GameMode.GAME_MODE_NORMAL)
                                    .addBaseBetsMinor(100)
                                    .addBaseBetsMinor(200)
                                    .build())
                        .getOffer();
                    assertEquals(game, offer.getGame());

                    var demo = Cards.StartRequest.newBuilder()
                        .setRequestId(UUID.randomUUID().toString())
                        .setGame(variant)
                        .setBetMinor(totalBet);
                    if (blackjack) {
                        demo.setBlackjackWagers(wagers);
                    }
                    String prefix = "/" + game;
                    String otherPrefix = blackjack ? "/hilo" : "/blackjack";
                    var guest = rgs.call(CardsServiceGrpc.getStartMethod(), null, demo.build(), prefix);
                    assertEquals(variant, guest.getRound().getGame());
                    assertEquals(guest, rgs.call(CardsServiceGrpc.getStartMethod(), null, demo.build()));
                    var guestLookup = Cards.GetRoundRequest.newBuilder()
                        .setRoundId(guest.getRound().getRoundId())
                        .build();
                    assertEquals(guest.getRound(),
                            rgs.call(CardsServiceGrpc.getGetRoundMethod(), null, guestLookup, prefix).getRound());
                    assertEquals(guest.getRound(),
                            rgs.call(CardsServiceGrpc.getGetRoundMethod(), null, guestLookup).getRound());
                    assertCode(Status.Code.NOT_FOUND,
                            () -> rgs.call(CardsServiceGrpc.getGetRoundMethod(), null, guestLookup, otherPrefix));
                    assertCode(Status.Code.INVALID_ARGUMENT,
                            () -> rgs.call(CardsServiceGrpc.getStartMethod(), null, demo.build(), otherPrefix));
                    if (guest.getRound().getResult() == Cards.Result.RESULT_ACTIVE) {
                        var guestMove = Cards.MoveRequest.newBuilder()
                            .setRoundId(guest.getRound().getRoundId())
                            .setVersion(guest.getRound().getVersion())
                            .setAction(blackjack ? Cards.Action.ACTION_STAND
                                    : guest.getRound().getCards(0).getRank() < 7 ? Cards.Action.ACTION_HIGHER
                                            : Cards.Action.ACTION_LOWER)
                            .build();
                        assertEquals(variant,
                                rgs.call(CardsServiceGrpc.getMoveMethod(), null, guestMove, prefix)
                                    .getRound()
                                    .getGame());
                    }
                    if (blackjack) {
                        assertEquals(List.of(1, 5),
                                guest.getRound()
                                    .getBlackjack()
                                    .getHandsList()
                                    .stream()
                                    .map(Cards.BlackjackHand::getSeat)
                                    .toList());
                    }

                    var issued = rgs.call(getLaunchMethod(), operator,
                            LaunchRequest.newBuilder().setOfferKey(game).setPlayerReference(game + "-player").build());
                    var launch = redeem(rgs, issued);
                    String token = launch.getSessionToken();
                    var request = standardSpin().toBuilder();
                    if (blackjack) {
                        var duplicate = wagers.toBuilder()
                            .setBets(0, Cards.BlackjackBet.newBuilder().setSeat(1).setBetMinor(200));
                        assertCode(Status.Code.INVALID_ARGUMENT,
                                () -> spin(rgs, token, request.clone().setBlackjackWagers(duplicate).build()));
                        var unsupported = wagers.toBuilder()
                            .setBets(0, Cards.BlackjackBet.newBuilder().setSeat(5).setBetMinor(50));
                        assertCode(Status.Code.FAILED_PRECONDITION,
                                () -> spin(rgs, token, request.clone().setBlackjackWagers(unsupported).build()));
                        request.setBlackjackWagers(wagers);
                    }
                    Round round = spin(rgs, token, request.build());
                    assertTrue(round.hasCards());
                    String id = round.getSummary().getId();
                    assertEquals(totalBet, round.getSummary().getWagerMinor());
                    assertEquals(id, spin(rgs, token, request.build()).getSummary().getId());
                    if (blackjack) {
                        assertEquals(List.of(1, 5),
                                round.getSummary()
                                    .getBlackjackWagers()
                                    .getBetsList()
                                    .stream()
                                    .map(Cards.BlackjackBet::getSeat)
                                    .toList());
                        var changed = wagers.toBuilder().setBets(0, wagers.getBets(0).toBuilder().setSeat(4));
                        assertCode(Status.Code.ALREADY_EXISTS,
                                () -> spin(rgs, token, request.clone().setBlackjackWagers(changed).build()));
                    }
                    var lookup = GetRoundRequest.newBuilder().setRoundId(id).build();
                    assertEquals(variant, rgs.call(getGetRoundMethod(), token, lookup).getRound().getCards().getGame());

                    if (round.getCards().getResult() == Cards.Result.RESULT_ACTIVE) {
                        if (blackjack) {
                            assertEquals(1, round.getCards().getBlackjack().getDealerCardsCount());
                        }
                        Cards.Action action = blackjack ? Cards.Action.ACTION_STAND
                                : round.getCards().getCards(0).getRank() < 7 ? Cards.Action.ACTION_HIGHER
                                        : Cards.Action.ACTION_LOWER;
                        var move = MoveCardsRequest.newBuilder()
                            .setMove(Cards.MoveRequest.newBuilder()
                                .setRoundId(id)
                                .setVersion(round.getCards().getVersion())
                                .setAction(action))
                            .build();
                        assertCode(Status.Code.UNAUTHENTICATED, () -> rgs.call(getMoveCardsMethod(), null, move));
                        round = rgs.call(getMoveCardsMethod(), token, move).getRound();
                        assertEquals(round.getCards(),
                                rgs.call(getMoveCardsMethod(), token, move).getRound().getCards());
                    }
                    if (blackjack && round.getCards().getResult() == Cards.Result.RESULT_ACTIVE) {
                        assertEquals(5, round.getCards().getBlackjack().getActiveSeat());
                        assertEquals(1, round.getCards().getBlackjack().getDealerCardsCount());
                    }
                    if (round.getCards().getResult() == Cards.Result.RESULT_ACTIVE) {
                        round = rgs
                            .call(getMoveCardsMethod(), token, MoveCardsRequest.newBuilder()
                                .setMove(Cards.MoveRequest.newBuilder()
                                    .setRoundId(id)
                                    .setVersion(round.getCards().getVersion())
                                    .setAction(blackjack ? Cards.Action.ACTION_STAND : Cards.Action.ACTION_CASH_OUT))
                                .build())
                            .getRound();
                    }
                    if (round.getSummary().getStatus() == RoundStatus.ROUND_STATUS_PENDING) {
                        round = awaitSettlement(rgs, token, lookup);
                    }
                    assertEquals(RoundStatus.ROUND_STATUS_SETTLED, round.getSummary().getStatus());
                    assertEquals(round.getCards().getPayoutMinor(), round.getSummary().getPayoutMinor());
                    if (blackjack) {
                        assertEquals(round.getCards().getPayoutMinor(),
                                round.getCards()
                                    .getBlackjack()
                                    .getHandsList()
                                    .stream()
                                    .mapToLong(Cards.BlackjackHand::getPayoutMinor)
                                    .sum());
                    }
                    assertEquals(launch.getSession().getBalanceMinor() - totalBet + round.getCards().getPayoutMinor(),
                            round.getBalanceAfterMinor());
                    var history = rgs.call(getListRoundsMethod(), token, ListRoundsRequest.getDefaultInstance());
                    assertEquals(List.of(id), history.getRoundsList().stream().map(RoundSummary::getId).toList());
                }
                hiloEngine.close();
                var blackjackDemo = Cards.StartRequest.newBuilder()
                    .setGame(Cards.Game.GAME_BLACKJACK)
                    .setRequestId(UUID.randomUUID().toString())
                    .setBetMinor(20)
                    .build();
                assertEquals(Cards.Game.GAME_BLACKJACK,
                        rgs.call(CardsServiceGrpc.getStartMethod(), null, blackjackDemo, "/blackjack")
                            .getRound()
                            .getGame());
            }
        }
    }

    private static void assertCardEngineScope(RgsTestSupport.Engine engine, String token, String otherToken,
            Cards.Game game, Cards.Game otherGame) {
        URI endpoint = URI.create(engine.endpoint());
        var channel = NettyChannelBuilder.forAddress(endpoint.getHost(), endpoint.getPort()).usePlaintext().build();
        try {
            var authorization = Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER);
            var headers = new Metadata();
            headers.put(authorization, "Bearer " + token);
            var stub = CardsEngineServiceGrpc.newBlockingStub(channel).withDeadlineAfter(2, TimeUnit.SECONDS);
            var authorized = stub.withInterceptors(MetadataUtils.newAttachHeadersInterceptor(headers));
            var quote = Cards.QuoteRequest.newBuilder().setGame(game).setBetMinor(20).build();
            assertFalse(authorized.quote(quote).getFingerprint().isBlank());
            assertCode(Status.Code.INVALID_ARGUMENT,
                    () -> authorized.quote(quote.toBuilder().setGame(otherGame).build()));
            var foreignHeaders = new Metadata();
            foreignHeaders.put(authorization, "Bearer " + otherToken);
            assertCode(Status.Code.UNAUTHENTICATED,
                    () -> stub.withInterceptors(MetadataUtils.newAttachHeadersInterceptor(foreignHeaders))
                        .quote(quote));
        }
        finally {
            channel.shutdownNow();
        }
    }

    @Test
    void minesKeepsBoardPrivateAndSettlesOnceAfterCashOut() throws Exception {
        var sandbox = Sandbox.configured();
        String binary = System.getenv("RGS_TEST_MINES_ENGINE_BINARY");
        assumeTrue(binary != null && !binary.isBlank(), "Set RGS_TEST_MINES_ENGINE_BINARY to the Mines engine");
        String engineToken = Tokens.issue();
        record Example(String game, int mineCount, Mines.SpireRisk risk, int columns, int payout) {
        }
        for (var example : List.of(new Example("mines", 3, null, 5, 109), new Example("spire", 1, null, 3, 144),
                new Example("spire", 1, Mines.SpireRisk.SPIRE_RISK_LOW, 4, 128),
                new Example("spire", 1, Mines.SpireRisk.SPIRE_RISK_MEDIUM, 3, 144),
                new Example("spire", 1, Mines.SpireRisk.SPIRE_RISK_HIGH, 2, 192))) {
            String game = example.game();
            boolean spire = game.equals("spire");
            assumeTrue(!spire || System.getenv("RGS_TEST_SPIRE_ENGINE_BINARY") != null,
                    "Set RGS_TEST_SPIRE_ENGINE_BINARY to the Spire engine");
            try (var pool = Database.openPool(sandbox.databaseUrl())) {
                SandboxDatabaseSetup.migrate(pool);
                var jdbc = JdbcClient.create(pool);
                String operator = operator(jdbc);
                try (var tumble = sandbox.startEngine();
                        var mines = spire ? RgsTestSupport.Engine
                            .startSpire(System.getenv("RGS_TEST_SPIRE_ENGINE_BINARY"), engineToken)
                                : RgsTestSupport.Engine.startMines(binary, engineToken);
                        var rgs = new RgsTestSupport("sandbox", sandbox.databaseUrl(), tumble.endpoint(),
                                sandbox.engineToken(),
                                "--" + (spire ? "SPIRE" : "MINES") + "_ENGINE_URL=" + mines.endpoint(),
                                "--" + (spire ? "SPIRE" : "MINES") + "_ENGINE_TOKEN=" + engineToken)) {
                    var publish = PublishOfferRequest.newBuilder()
                        .setGame(game)
                        .setSkin(game)
                        .setKey(game)
                        .setTitle("Casino Mines")
                        .addBaseBetsMinor(100)
                        .addModes(GameMode.GAME_MODE_NORMAL)
                        .build();
                    rgs.call(getPublishOfferMethod(), operator, publish);
                    var launch = LaunchRequest.newBuilder()
                        .setOfferKey(game)
                        .setPlayerReference(game + "-player")
                        .build();
                    var issued = rgs.call(getLaunchMethod(), operator, launch);
                    String session = redeem(rgs, issued).getSessionToken();

                    assertCode(Status.Code.INVALID_ARGUMENT, () -> spin(rgs, session, standardSpin()));
                    var input = standardSpin().toBuilder().setMineCount(example.mineCount());
                    if (example.risk() != null) {
                        input.setSpireRisk(example.risk());
                    }
                    var request = input.build();
                    var active = spin(rgs, session, request);
                    assertEquals(RoundStatus.ROUND_STATUS_PENDING, active.getSummary().getStatus());
                    assertEquals(999_900, active.getBalanceAfterMinor());
                    assertEquals(Mines.Status.STATUS_ACTIVE, active.getMines().getStatus());
                    assertEquals(0, active.getMines().getMineTilesCount());
                    assertEquals(active, spin(rgs, session, request));
                    assertEquals(example.risk() != null, active.getMines().hasSpireRisk());
                    assertEquals(example.risk() != null, active.getSummary().hasSpireRisk());
                    if (example.risk() != null) {
                        assertEquals(example.risk(), active.getMines().getSpireRisk());
                        assertEquals(example.risk(), active.getSummary().getSpireRisk());
                        assertCode(Status.Code.ALREADY_EXISTS,
                                () -> spin(rgs, session, request.toBuilder()
                                    .setSpireRisk(example.risk() == Mines.SpireRisk.SPIRE_RISK_LOW
                                            ? Mines.SpireRisk.SPIRE_RISK_MEDIUM : Mines.SpireRisk.SPIRE_RISK_LOW)
                                    .build()));
                    }
                    String id = active.getSummary().getId();
                    assertWalletEntries(rgs, operator, id, List.of("debit"));
                    jdbc.sql(
                            """
                                    INSERT INTO rgs.wager_limits (operator_id, game_key, player_reference, blocked, reason, updated_by)
                                    SELECT id, ?, ?, true, 'Account review', 'test'
                                    FROM rgs.operators WHERE credential_digest = ?
                                    """)
                        .params(game, launch.getPlayerReference(), Tokens.digest(operator))
                        .update();
                    var resume = redeem(rgs, rgs.call(getLaunchMethod(), operator, launch));
                    assertEquals(id, resume.getSession().getPendingRound().getId());

                    byte[] raw = jdbc.sql("SELECT mines_state FROM rgs.rounds WHERE id = ?")
                        .param(UUID.fromString(id))
                        .query(byte[].class)
                        .single();
                    int mask = Mines.State.parseFrom(raw).getMineMask();
                    assertEquals(spire ? Mines.Variant.VARIANT_SPIRE : Mines.Variant.VARIANT_CASINO,
                            active.getMines().getVariant());
                    if (spire) {
                        assertCode(Status.Code.INVALID_ARGUMENT,
                                () -> rgs.call(getMoveMinesMethod(), session,
                                        MoveMinesRequest.newBuilder()
                                            .setMove(Mines.MoveRequest.newBuilder()
                                                .setRoundId(id)
                                                .setVersion(1)
                                                .setTile(example.columns()))
                                            .build()));
                    }
                    int safe = Integer.numberOfTrailingZeros(~mask);
                    var reveal = MoveMinesRequest.newBuilder()
                        .setMove(Mines.MoveRequest.newBuilder()
                            .setRoundId(id)
                            .setVersion(active.getMines().getVersion())
                            .setTile(safe))
                        .build();
                    var picked = rgs.call(getMoveMinesMethod(), session, reveal).getRound();
                    assertEquals(List.of(safe), picked.getMines().getPicksList());
                    assertEquals(0, picked.getMines().getMineTilesCount());
                    assertEquals(picked, rgs.call(getMoveMinesMethod(), session, reveal).getRound());
                    assertEquals(picked,
                            rgs.call(getGetRoundMethod(), session, GetRoundRequest.newBuilder().setRoundId(id).build())
                                .getRound());

                    var cash = MoveMinesRequest.newBuilder()
                        .setMove(Mines.MoveRequest.newBuilder()
                            .setRoundId(id)
                            .setVersion(picked.getMines().getVersion())
                            .setCashOut(true))
                        .build();
                    var settled = rgs.call(getMoveMinesMethod(), resume.getSessionToken(), cash).getRound();
                    assertEquals(RoundStatus.ROUND_STATUS_SETTLED, settled.getSummary().getStatus());
                    assertEquals(Mines.Status.STATUS_CASHED_OUT, settled.getMines().getStatus());
                    assertEquals(example.payout(), settled.getSummary().getPayoutMinor());
                    assertEquals(999_900 + example.payout(), settled.getBalanceAfterMinor());
                    assertEquals(spire ? 8 : 3, settled.getMines().getMineTilesCount());
                    assertEquals(settled, rgs.call(getMoveMinesMethod(), session, cash).getRound());
                    assertWalletEntries(rgs, operator, id, List.of("debit", "credit"));
                    assertCode(Status.Code.PERMISSION_DENIED, () -> rgs.call(getLaunchMethod(), operator, launch));
                }
            }
        }
    }

    @Test
    void disabledInteractiveOfferCanResumeAndSettleItsPendingRound() throws Exception {
        var sandbox = Sandbox.configured();
        String binary = System.getenv("RGS_TEST_MINES_ENGINE_BINARY");
        assumeTrue(binary != null && !binary.isBlank(), "Set RGS_TEST_MINES_ENGINE_BINARY to the Mines engine");
        String engineToken = Tokens.issue();
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            var jdbc = JdbcClient.create(pool);
            String operator = operator(jdbc);
            try (var tumble = sandbox.startEngine();
                    var mines = RgsTestSupport.Engine.startMines(binary, engineToken);
                    var rgs = new RgsTestSupport("sandbox", sandbox.databaseUrl(), tumble.endpoint(),
                            sandbox.engineToken(), "--MINES_ENGINE_URL=" + mines.endpoint(),
                            "--MINES_ENGINE_TOKEN=" + engineToken)) {
                var offer = PublishOfferRequest.newBuilder()
                    .setGame("mines")
                    .setSkin("mines")
                    .setKey("mines")
                    .setTitle("Casino Mines")
                    .addBaseBetsMinor(100)
                    .addModes(GameMode.GAME_MODE_NORMAL)
                    .build();
                rgs.call(getPublishOfferMethod(), operator, offer);
                var launch = LaunchRequest.newBuilder()
                    .setOfferKey("mines")
                    .setPlayerReference("recovery-player")
                    .build();
                var original = redeem(rgs, rgs.call(getLaunchMethod(), operator, launch));
                String initialToken = original.getSessionToken();
                var active = spin(rgs, initialToken, standardSpin().toBuilder().setMineCount(3).build());
                String id = active.getSummary().getId();
                assertEquals(RoundStatus.ROUND_STATUS_PENDING, active.getSummary().getStatus());

                rgs.call(getPublishOfferMethod(), operator, offer);
                rgs.call(getSetOfferEnabledMethod(), operator,
                        SetOfferEnabledRequest.newBuilder().setKey("mines").setEnabled(false).build());
                rgs.call(getEndSessionMethod(), initialToken, EndSessionRequest.getDefaultInstance());

                assertCode(Status.Code.NOT_FOUND, () -> rgs.call(getLaunchMethod(), operator,
                        launch.toBuilder().setPlayerReference("another-player").build()));
                var resumed = redeem(rgs, rgs.call(getLaunchMethod(), operator, launch));
                assertEquals(id, resumed.getSession().getPendingRound().getId());
                assertEquals(original.getSession().getOffer().getRevision(),
                        resumed.getSession().getOffer().getRevision());
                assertFalse(resumed.getSession().getOffer().getEnabled());
                var unusedLaunch = rgs.call(getLaunchMethod(), operator, launch);

                byte[] raw = jdbc.sql("SELECT mines_state FROM rgs.rounds WHERE id = ?")
                    .param(UUID.fromString(id))
                    .query(byte[].class)
                    .single();
                int safe = Integer.numberOfTrailingZeros(~Mines.State.parseFrom(raw).getMineMask());
                var move = Mines.MoveRequest.newBuilder().setRoundId(id).setVersion(active.getMines().getVersion());
                String token = resumed.getSessionToken();
                var picked = rgs
                    .call(getMoveMinesMethod(), token,
                            MoveMinesRequest.newBuilder().setMove(move.setTile(safe)).build())
                    .getRound();
                var settled = rgs
                    .call(getMoveMinesMethod(), token,
                            MoveMinesRequest.newBuilder()
                                .setMove(move.setVersion(picked.getMines().getVersion()).setCashOut(true))
                                .build())
                    .getRound();
                assertEquals(RoundStatus.ROUND_STATUS_SETTLED, settled.getSummary().getStatus());
                assertWalletEntries(rgs, operator, id, List.of("debit", "credit"));
                assertCode(Status.Code.UNAUTHENTICATED, () -> redeem(rgs, unusedLaunch));
                assertCode(Status.Code.NOT_FOUND, () -> rgs.call(getLaunchMethod(), operator, launch));
                assertCode(Status.Code.FAILED_PRECONDITION,
                        () -> spin(rgs, token, standardSpin().toBuilder().setMineCount(3).build()));
            }
        }
    }

    private static void retryNow(JdbcClient jdbc, String round) {
        jdbc.sql("UPDATE rgs.rounds SET next_attempt_at = now() WHERE id = ?").param(UUID.fromString(round)).update();
    }

    private static void awaitWalletOperation(JdbcClient jdbc, String round, String kind) throws InterruptedException {
        long deadline = System.nanoTime() + Duration.ofSeconds(5).toNanos();
        while (System.nanoTime() < deadline) {
            if (jdbc.sql("""
                    SELECT EXISTS (SELECT 1 FROM rgs.seamless_wallet_operations WHERE round_id = ? AND kind = ?)
                    """).params(UUID.fromString(round), kind).query(Boolean.class).single()) {
                return;
            }
            Thread.sleep(50);
        }
        fail("No wallet operation recorded for " + kind);
    }

    private static void assertWalletEntries(RgsTestSupport rgs, String operator, String round, List<String> kinds)
            throws Exception {
        var request = GetOperatorRoundRequest.newBuilder().setRoundId(round).build();
        var entries = rgs.call(getGetOperatorRoundMethod(), operator, request).getWalletEntriesList();
        assertEquals(kinds, entries.stream().map(WalletEntry::getKind).toList());
        assertEquals(kinds.stream().map(kind -> round + ":" + kind).toList(),
                entries.stream().map(WalletEntry::getReference).toList());
    }

    private static JsonNode walletJournal(HttpClient http, RgsTestSupport rgs, String token, UUID operator,
            String filter) throws Exception {
        var uri = URI.create(rgs.endpoint() + "/internal/operations/operators/" + operator + "/transactions?" + filter);
        var response = http.send(HttpRequest.newBuilder(uri)
            .timeout(Duration.ofSeconds(5))
            .header("Authorization", "Bearer " + token)
            .build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(200, response.statusCode(), response.body());
        return new JsonMapper().readTree(response.body()).get("rows");
    }

    private static UUID operatorId(JdbcClient jdbc, String credential) {
        return jdbc.sql("SELECT id FROM rgs.operators WHERE credential_digest = ?")
            .param(Tokens.digest(credential))
            .query(UUID.class)
            .single();
    }

    private static String operator(JdbcClient jdbc) {
        String token = Tokens.issue();
        SandboxDatabaseSetup.bootstrapOperator(jdbc, "test-" + UUID.randomUUID(), token);
        return token;
    }

    private static Offer publish(RgsTestSupport rgs, String operator, List<GameMode> modes) throws Exception {
        return rgs
            .call(getPublishOfferMethod(), operator,
                    PublishOfferRequest.newBuilder()
                        .setKey("spring")
                        .setTitle("Spring Tumble")
                        .setSkin("blossom-bounty")
                        .addAllBaseBetsMinor(List.of(50L, 100L))
                        .addAllModes(modes)
                        .build())
            .getOffer();
    }

    private static void enableOffer(RgsTestSupport rgs, String operator, boolean enabled) throws Exception {
        rgs.call(getSetOfferEnabledMethod(), operator,
                SetOfferEnabledRequest.newBuilder().setKey("spring").setEnabled(enabled).build());
    }

    private static LaunchResponse issueLaunch(RgsTestSupport rgs, String operator, String player) throws Exception {
        return rgs.call(getLaunchMethod(), operator,
                LaunchRequest.newBuilder().setOfferKey("spring").setPlayerReference(player).build());
    }

    private static RedeemLaunchResponse launch(RgsTestSupport rgs, String operator, String player) throws Exception {
        var issued = issueLaunch(rgs, operator, player);
        var session = redeem(rgs, issued);
        assertCode(Status.Code.UNAUTHENTICATED, () -> redeem(rgs, issued));
        return session;
    }

    private static RedeemLaunchResponse redeem(RgsTestSupport rgs, LaunchResponse issued) throws Exception {
        return rgs.call(getRedeemLaunchMethod(), null,
                RedeemLaunchRequest.newBuilder().setLaunchToken(issued.getLaunchToken()).build());
    }

    private static GetSessionResponse session(RgsTestSupport rgs, String player) throws Exception {
        return rgs.call(getGetSessionMethod(), player, GetSessionRequest.getDefaultInstance());
    }

    private static void rotate(RgsTestSupport rgs, String operator, String replacement) throws Exception {
        rgs.call(getRotateCredentialMethod(), operator,
                RotateCredentialRequest.newBuilder().setReplacementCredential(replacement).build());
    }

    @Test
    void backofficeUsesStaffSessionsAndReadsTheStoredRound() throws Exception {
        var sandbox = Sandbox.configured();
        var apiJar = RgsTestSupport.Backoffice.jar();
        String operationsToken = Tokens.issue();
        var password = "staff-test-password";
        var hash = new BCryptPasswordEncoder(4).encode(password);
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            var jdbc = JdbcClient.create(pool);
            String operator = operator(jdbc);
            String otherOperator = operator(jdbc);
            UUID operatorId = jdbc.sql("SELECT id FROM rgs.operators WHERE credential_digest = ?")
                .param(Tokens.digest(operator))
                .query(UUID.class)
                .single();
            UUID otherId = jdbc.sql("SELECT id FROM rgs.operators WHERE credential_digest = ?")
                .param(Tokens.digest(otherOperator))
                .query(UUID.class)
                .single();

            try (var engine = sandbox.startEngine();
                    var rgs = new RgsTestSupport("sandbox", sandbox.databaseUrl(), engine.endpoint(),
                            sandbox.engineToken(), "--rgs.operations.enabled=true",
                            "--BACKOFFICE_RGS_TOKEN=" + operationsToken);
                    var backoffice = RgsTestSupport.Backoffice.start(apiJar, rgs, operationsToken, "qa-staff", hash,
                            "")) {
                publish(rgs, operator, List.of(GameMode.GAME_MODE_NORMAL, GameMode.GAME_MODE_FEATURE_BUY));
                var request = standardSpin().toBuilder().setMode(GameMode.GAME_MODE_FEATURE_BUY).build();
                var player = launch(rgs, operator, "backoffice-test+player").getSessionToken();
                var round = spin(rgs, player, request);
                String roundId = round.getSummary().getId();
                if (round.getSummary().getStatus() == RoundStatus.ROUND_STATUS_PENDING) {
                    round = awaitSettlement(rgs, player, GetRoundRequest.newBuilder().setRoundId(roundId).build());
                }
                assertTrue(round.hasPlayback());

                String api = backoffice.endpoint() + "/api/backoffice";
                var http = HttpClient.newBuilder()
                    .cookieHandler(new CookieManager(null, CookiePolicy.ACCEPT_ALL))
                    .connectTimeout(Duration.ofSeconds(2))
                    .build();
                var mapper = new JsonMapper();
                String internal = rgs.endpoint() + "/internal/operations/operators";
                assertEquals(401, staffRequest(http, internal).statusCode());
                assertEquals(401,
                        http.send(HttpRequest.newBuilder(URI.create(internal))
                            .header("Authorization", "Bearer " + operator)
                            .GET()
                            .build(), HttpResponse.BodyHandlers.discarding()).statusCode());
                assertNotEquals(200, rgs.status("/api/backoffice/csrf"));
                assertEquals(401, staffRequest(http, api + "/rounds/" + roundId).statusCode());
                var bearer = HttpRequest.newBuilder(URI.create(api + "/operators"))
                    .header("Authorization", "Bearer " + operator)
                    .GET()
                    .build();
                assertEquals(401, http.send(bearer, HttpResponse.BodyHandlers.ofString()).statusCode());

                assertEquals(403,
                        staffPost(http, api + "/login", "username=qa-staff&password=" + password, null).statusCode());
                var csrf = mapper.readTree(staffRequest(http, api + "/csrf").body());
                assertEquals(401, staffPost(http, api + "/login", "username=qa-staff&password=incorrect",
                        csrf.get("token").asString())
                    .statusCode());
                var signedIn = staffPost(http, api + "/login", "username=qa-staff&password=" + password,
                        csrf.get("token").asString());
                assertEquals(204, signedIn.statusCode());
                String cookie = signedIn.headers().firstValue("Set-Cookie").orElseThrow();
                assertTrue(cookie.contains("WW_BACKOFFICE="));
                assertTrue(cookie.contains("HttpOnly"));
                assertTrue(cookie.contains("SameSite=Strict"));
                assertEquals("qa-staff",
                        mapper.readTree(staffRequest(http, api + "/session").body()).get("username").asString());
                csrf = mapper.readTree(staffRequest(http, api + "/csrf").body());
                String csrfToken = csrf.get("token").asString();
                String scopedApi = api + "/operators/" + operatorId;
                assertEquals(403, staffJson(http, "PUT", scopedApi + "/limits", "{}", csrfToken).statusCode());
                assertEquals(403, staffJson(http, "POST", scopedApi + "/promotions", "{}", csrfToken).statusCode());
                assertEquals(403, staffJson(http, "POST", api + "/planned-games", "{}", csrfToken).statusCode());

                var summary = mapper.readTree(staffRequest(http, api + "/overview").body());
                assertTrue(summary.get("roundsLastDay").asLong() >= 1);
                var performance = staffRequest(http,
                        api + "/overview/performance?days=7&game=tumble&operator=" + operatorId);
                assertEquals(200, performance.statusCode(), performance.body());
                var days = mapper.readTree(performance.body());
                assertEquals(7, days.size());
                long rounds = 0;
                long wagered = 0;
                long paid = 0;
                for (var day : days) {
                    rounds += day.get("rounds").asLong();
                    wagered += Long.parseLong(day.get("wageredMinor").asString());
                    paid += Long.parseLong(day.get("paidMinor").asString());
                }
                assertEquals(1, rounds);
                assertEquals(round.getSummary().getWagerMinor(), wagered);
                assertEquals(round.getSummary().getPayoutMinor(), paid);
                var emptyDay = staffRequest(http,
                        api + "/overview/performance?days=1&game=spire&operator=" + operatorId);
                assertEquals(200, emptyDay.statusCode(), emptyDay.body());
                assertEquals(0, mapper.readTree(emptyDay.body()).get(0).get("rounds").asLong());
                assertEquals(200, staffRequest(http, api + "/overview/performance?days=1").statusCode());
                assertEquals(400, staffRequest(http, api + "/overview/performance?days=91").statusCode());
                var directory = staffRequest(http, api + "/operators");
                assertEquals(200, directory.statusCode());
                assertFalse(directory.body().contains(operator));
                assertFalse(directory.body().contains("credential"));
                var offers = staffRequest(http, api + "/operators/" + operatorId + "/offers");
                assertTrue(mapper.readTree(offers.body()).has("offers"));
                var page = staffRequest(http,
                        scopedApi + "/rounds?game=tumble&playerReference=backoffice-test%2Bplayer");
                assertEquals(roundId, mapper.readTree(page.body()).get("rounds").get(0).get("id").asString());
                var otherPage = staffRequest(http, api + "/operators/" + otherId + "/rounds");
                assertFalse(otherPage.body().contains(roundId));
                var invalidFilter = staffRequest(http, scopedApi + "/rounds?game=unknown");
                assertEquals(400, invalidFilter.statusCode());
                assertEquals("Unknown game.", mapper.readTree(invalidFilter.body()).get("detail").asString());

                var detail = staffRequest(http, api + "/rounds/" + roundId);
                assertEquals(200, detail.statusCode());
                assertTrue(detail.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));
                var serialized = mapper.readTree(detail.body());
                assertEquals(operatorId.toString(), serialized.get("operator").get("id").asString());
                var payload = GetOperatorRoundResponse.newBuilder();
                JsonFormat.parser().merge(serialized.get("detail").toString(), payload);
                assertEquals(round.getPlayback(), payload.getRound().getPlayback());
                assertEquals("debit", payload.getWalletEntries(0).getKind());
                assertEquals(-10_000, payload.getWalletEntries(0).getAmountMinor());
                assertEquals(404, staffRequest(http, api + "/rounds/" + UUID.randomUUID()).statusCode());
                assertTrue(staffRequest(http, api + "/operators/" + operatorId + "/audit").body()
                    .contains("offer.published"));

                assertEquals(403, staffPost(http, api + "/logout", "", null).statusCode());
                csrf = mapper.readTree(staffRequest(http, api + "/csrf").body());
                assertEquals(204, staffPost(http, api + "/logout", "", csrf.get("token").asString()).statusCode());
                assertEquals(401, staffRequest(http, api + "/overview").statusCode());
            }
        }
    }

    @Test
    void staffOperationsCreditOnceAndEnforceScopedStakeLimits() throws Exception {
        var sandbox = Sandbox.configured();
        var apiJar = RgsTestSupport.Backoffice.jar();
        String operationsToken = Tokens.issue();
        String password = "staff-operations-test";
        String hash = new BCryptPasswordEncoder(4).encode(password);
        try (var pool = Database.openPool(sandbox.databaseUrl())) {
            SandboxDatabaseSetup.migrate(pool);
            try (var engine = sandbox.startEngine();
                    var rgs = new RgsTestSupport("sandbox", sandbox.databaseUrl(), engine.endpoint(),
                            sandbox.engineToken(), "--rgs.operations.enabled=true",
                            "--BACKOFFICE_RGS_TOKEN=" + operationsToken);
                    var backoffice = RgsTestSupport.Backoffice.start(apiJar, rgs, operationsToken, "ops-manager", hash,
                            "games.manage,operators.manage,promotions.manage,limits.manage")) {
                var http = HttpClient.newBuilder()
                    .cookieHandler(new CookieManager(null, CookiePolicy.ACCEPT_ALL))
                    .connectTimeout(Duration.ofSeconds(2))
                    .build();
                var mapper = new JsonMapper();
                String api = backoffice.endpoint() + "/api/backoffice";
                String csrf = mapper.readTree(staffRequest(http, api + "/csrf").body()).get("token").asString();
                assertEquals(204, staffPost(http, api + "/login", "username=ops-manager&password=" + password, csrf)
                    .statusCode());
                csrf = mapper.readTree(staffRequest(http, api + "/csrf").body()).get("token").asString();
                assertTrue(staffRequest(http, api + "/session").body().contains("promotions.manage"));
                var games = mapper.readTree(staffRequest(http, api + "/games").body());
                assertEquals(8, games.size());
                assertTrue(java.util.stream.IntStream.range(0, games.size())
                    .mapToObj(games::get)
                    .anyMatch(game -> game.get("key").asString().equals("shell")));
                String plannedKey = "roadmap-" + UUID.randomUUID();
                String plan = """
                        {"key":"%s","title":"Test road map game","family":"Arcade"}
                        """.formatted(plannedKey);
                assertEquals(403, staffJson(http, "POST", api + "/planned-games", plan, null).statusCode());
                var added = staffJson(http, "POST", api + "/planned-games", plan, csrf);
                assertEquals(200, added.statusCode(), added.body());
                assertEquals("ops-manager", mapper.readTree(added.body()).get("createdBy").asString());
                assertEquals(added.body(), staffJson(http, "POST", api + "/planned-games", plan, csrf).body());
                assertEquals(409, staffJson(http, "POST", api + "/planned-games",
                        plan.replace("Test road map game", "Another title"), csrf)
                    .statusCode());
                assertEquals(409,
                        staffJson(http, "POST", api + "/planned-games", plan.replace(plannedKey, "tumble"), csrf)
                            .statusCode());
                assertTrue(staffRequest(http, api + "/planned-games").body().contains(plannedKey));
                assertFalse(staffRequest(http, api + "/games").body().contains(plannedKey));

                String credential = Tokens.issue();
                String operatorKey = "ops-" + UUID.randomUUID();
                String provision = """
                        {"key":"%s","credential":"%s"}
                        """.formatted(operatorKey, credential);
                var created = staffJson(http, "POST", api + "/operators", provision, csrf);
                assertEquals(200, created.statusCode());
                assertFalse(created.body().contains(credential));
                String id = mapper.readTree(created.body()).get("id").asString();
                assertEquals(id,
                        mapper.readTree(staffJson(http, "POST", api + "/operators", provision, csrf).body())
                            .get("id")
                            .asString());
                String operator = api + "/operators/" + id;
                var published = staffJson(http, "POST", operator + "/offers", """
                        {"key":"spring","title":"Blossom Bounty","game":"tumble","skin":"blossom-bounty",
                         "baseBetsMinor":["100"],"modes":["GAME_MODE_NORMAL","GAME_MODE_FEATURE_BUY"]}
                        """, csrf);
                assertEquals(200, published.statusCode(), published.body());
                String player = launch(rgs, credential, "ops-test-player").getSessionToken();
                long opening = session(rgs, player).getSession().getBalanceMinor();
                assertTrue(
                        staffRequest(http, operator + "/players?search=ops-test").body().contains("ops-test-player"));

                String grant = """
                        {"id":"%s","label":"Launch credit","game":"tumble","playerReference":"ops-test-player",
                         "amountMinor":2000}
                        """.formatted(UUID.randomUUID());
                assertEquals(403, staffJson(http, "POST", operator + "/promotions", grant, null).statusCode());
                var credited = staffJson(http, "POST", operator + "/promotions", grant, csrf);
                assertEquals(200, credited.statusCode(), credited.body());
                assertEquals(credited.body(), staffJson(http, "POST", operator + "/promotions", grant, csrf).body());
                assertEquals(409, staffJson(http, "POST", operator + "/promotions",
                        grant.replace("\"amountMinor\":2000", "\"amountMinor\":3000"), csrf)
                    .statusCode());
                assertEquals(opening + 2000, session(rgs, player).getSession().getBalanceMinor());
                assertEquals(1,
                        mapper.readTree(staffRequest(http, operator + "/promotions?game=tumble").body())
                            .get("grants")
                            .size());
                var journal = staffRequest(http, operator + "/transactions?playerReference=ops-test-player");
                assertEquals(200, journal.statusCode(), journal.body());
                assertTrue(journal.body().contains("\"kind\":\"promotion\""));
                launch(rgs, credential, "ops-test-player+history");
                assertScopedPromotionHistory(http, mapper, operator + "/promotions", csrf);

                var cap = staffJson(http, "PUT", operator + "/limits", """
                        {"game":"tumble","playerReference":"","maxWagerMinor":200,"blocked":false,"enabled":true,
                         "reason":"Wager cap"}
                        """, csrf);
                assertEquals(200, cap.statusCode(), cap.body());
                assertEquals(1, mapper.readTree(staffRequest(http, operator + "/limits?game=tumble").body()).size());
                var featureBuy = standardSpin().toBuilder().setMode(GameMode.GAME_MODE_FEATURE_BUY).build();
                assertCode(Status.Code.FAILED_PRECONDITION, () -> spin(rgs, player, featureBuy));
                var accepted = standardSpin();
                var round = spin(rgs, player, accepted);
                if (round.getSummary().getStatus() == RoundStatus.ROUND_STATUS_PENDING) {
                    round = awaitSettlement(rgs, player,
                            GetRoundRequest.newBuilder().setRoundId(round.getSummary().getId()).build());
                }
                assertEquals(RoundStatus.ROUND_STATUS_SETTLED, round.getSummary().getStatus());

                String block = """
                        {"game":"tumble","playerReference":"ops-test-player","blocked":true,"enabled":true,
                         "reason":"Account review"}
                        """;
                assertEquals(200, staffJson(http, "PUT", operator + "/limits", block, csrf).statusCode());
                assertCode(Status.Code.PERMISSION_DENIED, () -> spin(rgs, player, standardSpin()));
                assertCode(Status.Code.PERMISSION_DENIED, () -> issueLaunch(rgs, credential, "ops-test-player"));
                assertEquals(round, spin(rgs, player, accepted));
                assertEquals(200, staffJson(http, "PUT", operator + "/limits",
                        block.replace("\"enabled\":true", "\"enabled\":false"), csrf)
                    .statusCode());
                assertNotNull(issueLaunch(rgs, credential, "ops-test-player"));

                assertEquals(200,
                        staffJson(http, "PUT", operator + "/offers/spring", "{\"enabled\":false}", csrf).statusCode());
                assertCode(Status.Code.NOT_FOUND, () -> issueLaunch(rgs, credential, "ops-test-player"));
                var revoked = staffJson(http, "POST", operator + "/players/revoke-sessions",
                        "{\"playerReference\":\"ops-test-player\"}", csrf);
                assertEquals(200, revoked.statusCode(), revoked.body());
                assertTrue(mapper.readTree(revoked.body()).get("revokedCount").asInt() >= 1);
                assertCode(Status.Code.UNAUTHENTICATED, () -> session(rgs, player));
                String audit = staffRequest(http, operator + "/audit").body();
                assertTrue(audit.contains("promotion.credited") && audit.contains("limit.saved")
                        && audit.contains("offer.availability") && audit.contains("ops-manager"));
                assertFalse(audit.contains(credential));
            }
        }
    }

    private static void assertScopedPromotionHistory(HttpClient http, JsonMapper mapper, String url, String csrf)
            throws Exception {
        String player = "ops-test-player+history";
        for (int i = 0; i < 26; i++) {
            String grant = """
                    {"id":"%s","label":"History credit","game":"tumble","playerReference":"%s","amountMinor":1}
                    """.formatted(UUID.randomUUID(), player);
            var credited = staffJson(http, "POST", url, grant, csrf);
            assertEquals(200, credited.statusCode(), credited.body());
        }
        String exact = url + "?game=tumble&playerReference=ops-test-player%2Bhistory";
        var firstResponse = staffRequest(http, exact);
        assertEquals(200, firstResponse.statusCode(), firstResponse.body());
        var first = mapper.readTree(firstResponse.body());
        assertEquals(25, first.get("grants").size());
        first.get("grants").forEach(grant -> assertEquals(player, grant.get("playerReference").asString()));
        String cursor = first.get("nextBefore").asString();
        var next = mapper.readTree(staffRequest(http, exact + "&before=" + cursor).body());
        assertEquals(1, next.get("grants").size());
        assertEquals(player, next.get("grants").get(0).get("playerReference").asString());

        String other = url + "?game=tumble&playerReference=ops-test-player";
        var otherPage = mapper.readTree(staffRequest(http, other).body());
        assertEquals(1, otherPage.get("grants").size());
        assertEquals(0, mapper.readTree(staffRequest(http, other + "&before=" + cursor).body()).get("grants").size());
        var unfiltered = mapper.readTree(staffRequest(http, url + "?game=tumble&before=" + cursor).body());
        assertEquals(2, unfiltered.get("grants").size());
    }

    private static HttpResponse<String> staffJson(HttpClient http, String method, String url, String json, String csrf)
            throws Exception {
        var request = HttpRequest.newBuilder(URI.create(url))
            .timeout(Duration.ofSeconds(10))
            .header("Content-Type", "application/json")
            .method(method, HttpRequest.BodyPublishers.ofString(json));
        if (csrf != null) {
            request.header("X-CSRF-TOKEN", csrf);
        }
        return http.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static HttpResponse<String> staffRequest(HttpClient http, String url) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(5)).GET().build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private static HttpResponse<String> staffPost(HttpClient http, String url, String form, String csrf)
            throws Exception {
        var request = HttpRequest.newBuilder(URI.create(url))
            .timeout(Duration.ofSeconds(5))
            .header("Content-Type", "application/x-www-form-urlencoded")
            .POST(HttpRequest.BodyPublishers.ofString(form));
        if (csrf != null) {
            request.header("X-CSRF-TOKEN", csrf);
        }
        return http.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static SpinRequest standardSpin() {
        return SpinRequest.newBuilder().setRequestId(UUID.randomUUID().toString()).setBaseBetMinor(100).build();
    }

    private static Round spin(RgsTestSupport rgs, String player, SpinRequest request) throws Exception {
        return rgs.call(getSpinMethod(), player, request).getRound();
    }

    private static Round awaitSettlement(RgsTestSupport rgs, String session, GetRoundRequest request) throws Exception {
        long deadline = System.nanoTime() + Duration.ofSeconds(15).toNanos();
        while (System.nanoTime() < deadline) {
            var round = rgs.call(getGetRoundMethod(), session, request).getRound();
            if (round.getSummary().getStatus() == RoundStatus.ROUND_STATUS_SETTLED) {
                return round;
            }
            Thread.sleep(150);
        }
        return fail("Recovery did not settle the pending round");
    }

    private static void assertCode(Status.Code code, org.junit.jupiter.api.function.Executable call) {
        assertEquals(code, assertThrows(StatusRuntimeException.class, call).getStatus().getCode());
    }

    private static String endpoint(Server server) {
        return "http://127.0.0.1:" + server.getPort();
    }

    private static <T> void reply(StreamObserver<T> response, Supplier<T> result) {
        try {
            response.onNext(result.get());
            response.onCompleted();
        }
        catch (StatusRuntimeException error) {
            response.onError(error);
        }
    }

    private record Sandbox(String databaseUrl, String engineBinary, String engineToken) {

        static Sandbox configured() {
            String databaseUrl = System.getenv("RGS_TEST_DATABASE_URL");
            String engineBinary = System.getenv("RGS_TEST_ENGINE_BINARY");
            assumeTrue(databaseUrl != null && !databaseUrl.isBlank() && engineBinary != null && !engineBinary.isBlank(),
                    "Set RGS_TEST_DATABASE_URL and RGS_TEST_ENGINE_BINARY to run sandbox tests");
            return new Sandbox(databaseUrl, engineBinary, Tokens.issue());
        }

        RgsTestSupport.Engine startEngine() throws Exception {
            return RgsTestSupport.Engine.start(engineBinary, databaseUrl, engineToken, false);
        }

        RgsTestSupport startRgs(String engine) {
            return new RgsTestSupport("sandbox", databaseUrl, engine, engineToken);
        }

        RgsTestSupport startRgs(String engine, RgsTestSupport.MockWallet wallet) {
            return new RgsTestSupport("sandbox", databaseUrl, engine, engineToken,
                    "--RGS_SEAMLESS_WALLET_URL=" + wallet.endpoint(), "--RGS_SEAMLESS_WALLET_TOKEN=" + wallet.token());
        }
    }

    private static final class EngineFault extends TumbleSettlementServiceGrpc.TumbleSettlementServiceImplBase
            implements AutoCloseable {

        private final ManagedChannel channel;

        private final TumbleSettlementServiceGrpc.TumbleSettlementServiceBlockingStub upstream;

        private final Server server;

        private final boolean loseResponse;

        private volatile Tumble.RoundResolution committed;

        EngineFault(String endpoint, String token, boolean loseResponse) throws Exception {
            var uri = URI.create(endpoint);
            channel = NettyChannelBuilder.forAddress(uri.getHost(), uri.getPort()).usePlaintext().build();
            var headers = new io.grpc.Metadata();
            headers.put(io.grpc.Metadata.Key.of("authorization", io.grpc.Metadata.ASCII_STRING_MARSHALLER),
                    "Bearer " + token);
            upstream = TumbleSettlementServiceGrpc.newBlockingStub(channel)
                .withInterceptors(MetadataUtils.newAttachHeadersInterceptor(headers));
            this.loseResponse = loseResponse;
            try {
                server = NettyServerBuilder.forAddress(new InetSocketAddress("127.0.0.1", 0))
                    .addService(this)
                    .build()
                    .start();
            }
            catch (Exception error) {
                channel.shutdownNow();
                throw error;
            }
        }

        String endpoint() {
            return RgsIntegrationTests.endpoint(server);
        }

        @Override
        public void quoteWager(Tumble.QuoteWagerRequest request, StreamObserver<Tumble.QuoteWagerResponse> response) {
            reply(response, () -> upstream.quoteWager(request));
        }

        @Override
        public synchronized void resolveRound(Tumble.ResolveRoundRequest request,
                StreamObserver<Tumble.ResolveRoundResponse> response) {
            if (!loseResponse) {
                response.onError(
                        Status.UNAVAILABLE.withDescription("test: interrupted before evaluation").asRuntimeException());
                return;
            }
            reply(response, () -> {
                var result = upstream.resolveRound(request);
                if (committed == null) {
                    committed = result.getResolution();
                    throw Status.UNAVAILABLE.withDescription("test: response lost after commit").asRuntimeException();
                }
                return result;
            });
        }

        @Override
        public void voidRound(Tumble.VoidRoundRequest request, StreamObserver<Tumble.VoidRoundResponse> response) {
            reply(response, () -> upstream.voidRound(request));
        }

        @Override
        public void close() throws InterruptedException {
            server.shutdownNow();
            channel.shutdownNow();
            server.awaitTermination(3, TimeUnit.SECONDS);
            channel.awaitTermination(3, TimeUnit.SECONDS);
        }

    }

}
