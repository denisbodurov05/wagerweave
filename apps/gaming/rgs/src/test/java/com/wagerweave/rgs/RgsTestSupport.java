package com.wagerweave.rgs;

import com.google.protobuf.Message;
import com.google.protobuf.Struct;
import com.google.protobuf.util.JsonFormat;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import io.grpc.MethodDescriptor;
import io.grpc.Status;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Stream;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.ConfigurableWebServerApplicationContext;
import rgs.v1.OperatorServiceGrpc;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

final class RgsTestSupport implements AutoCloseable {

    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build();

    private final ConfigurableWebServerApplicationContext context;

    private final String endpoint;

    RgsTestSupport(String mode, String databaseUrl, String engine, String engineToken, String... extra) {
        var arguments = Stream
            .concat(Stream.of("--spring.main.banner-mode=off", "--server.address=127.0.0.1", "--server.port=0",
                    "--logging.level.root=ERROR", "--rgs.mode=" + mode, "--RGS_DATABASE_URL=" + databaseUrl,
                    "--TUMBLE_ENGINE_URL=" + engine, "--TUMBLE_ENGINE_TOKEN=" + engineToken), Stream.of(extra))
            .toArray(String[]::new);
        context = (ConfigurableWebServerApplicationContext) new SpringApplicationBuilder(RgsApplication.class)
            .run(arguments);
        endpoint = "http://127.0.0.1:" + context.getWebServer().getPort();
        try {
            assertEquals(200, status(endpoint, "/readyz"));
        }
        catch (AssertionError | RuntimeException error) {
            context.close();
            throw error;
        }
    }

    String endpoint() {
        return endpoint;
    }

    int status(String path) {
        return status(endpoint, path);
    }

    record Backoffice(String endpoint, Process process) implements AutoCloseable {

        static Path jar() {
            String configured = System.getenv("RGS_TEST_BACKOFFICE_API_JAR");
            Path jar = Path.of(configured == null ? "../../backoffice/api/target/backoffice-api.jar" : configured);
            assumeTrue(Files.isRegularFile(jar), "Build the Backoffice API or set RGS_TEST_BACKOFFICE_API_JAR");
            return jar.toAbsolutePath();
        }

        static Backoffice start(Path jar, RgsTestSupport rgs, String token, String username, String passwordHash,
                String permissions) throws Exception {
            int port;
            try (var listener = new ServerSocket(0)) {
                port = listener.getLocalPort();
            }
            String executable = ProcessHandle.current().info().command().orElse("java");
            var command = new ProcessBuilder(executable, "-jar", jar.toString(), "--server.address=127.0.0.1",
                    "--server.port=" + port, "--spring.main.banner-mode=off", "--logging.level.root=ERROR")
                .redirectErrorStream(true)
                .redirectOutput(ProcessBuilder.Redirect.INHERIT);
            command.environment()
                .putAll(java.util.Map.of("BACKOFFICE_ADDR", "127.0.0.1:" + port, "BACKOFFICE_RGS_URL", rgs.endpoint(),
                        "BACKOFFICE_RGS_TOKEN", token, "BACKOFFICE_USERNAME", username, "BACKOFFICE_PASSWORD_HASH",
                        passwordHash, "BACKOFFICE_PERMISSIONS", permissions));
            var backoffice = new Backoffice("http://127.0.0.1:" + port, command.start());
            try {
                for (int attempt = 0; attempt < 160 && backoffice.process.isAlive(); attempt++) {
                    try {
                        if (status(backoffice.endpoint, "/readyz") == 200) {
                            return backoffice;
                        }
                    }
                    catch (java.util.concurrent.CompletionException ignored) {
                        // The API is starting.
                    }
                    Thread.sleep(50);
                }
                throw new IllegalStateException("Backoffice API did not become ready");
            }
            catch (Exception error) {
                backoffice.close();
                throw error;
            }
        }

        @Override
        public void close() throws InterruptedException {
            process.destroy();
            if (!process.waitFor(3, TimeUnit.SECONDS)) {
                process.destroyForcibly().waitFor();
            }
        }

    }

    record MockWallet(String endpoint, String token, Process process) implements AutoCloseable {

        static MockWallet start(String jar) throws Exception {
            return start(jar, true);
        }

        static MockWallet start(String jar, boolean loseResponse) throws Exception {
            String token = Tokens.issue();
            int port;
            try (var listener = new ServerSocket(0)) {
                port = listener.getLocalPort();
            }
            String java = ProcessHandle.current().info().command().orElse("java");
            var command = new ProcessBuilder(java, "-jar", jar, "--server.port=" + port,
                    "--spring.main.banner-mode=off", "--logging.level.root=ERROR")
                .redirectError(ProcessBuilder.Redirect.INHERIT);
            command.environment().put("RGS_SEAMLESS_WALLET_TOKEN", token);
            command.environment().put("MOCK_WALLET_LOSE_RESPONSE", Boolean.toString(loseResponse));
            var wallet = new MockWallet("http://127.0.0.1:" + port, token, command.start());
            try {
                for (int attempt = 0; attempt < 120 && wallet.process.isAlive(); attempt++) {
                    try {
                        if (status(wallet.endpoint, "/") == 200) {
                            return wallet;
                        }
                    }
                    catch (java.util.concurrent.CompletionException ignored) {
                        // The operator is starting.
                    }
                    Thread.sleep(50);
                }
                throw new IllegalStateException("Mock wallet did not start");
            }
            catch (Exception error) {
                wallet.close();
                throw error;
            }
        }

        long balance(String reference) throws Exception {
            String query = java.net.URLEncoder.encode(reference, StandardCharsets.UTF_8);
            var response = HTTP
                .send(HttpRequest.newBuilder(URI.create(endpoint + "/wallet/balance?playerReference=" + query))
                    .header("Authorization", "Bearer " + token)
                    .timeout(Duration.ofSeconds(3))
                    .build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(200, response.statusCode());
            var balance = Struct.newBuilder();
            JsonFormat.parser().merge(response.body(), balance);
            return (long) balance.getFieldsOrThrow("balanceMinor").getNumberValue();
        }

        @Override
        public void close() throws InterruptedException {
            process.destroy();
            if (!process.waitFor(3, TimeUnit.SECONDS)) {
                process.destroyForcibly().waitFor();
            }
        }

    }

    static final class CreditReplyFault implements AutoCloseable {

        private final HttpServer server;

        private final JsonMapper json = new JsonMapper();

        private final AtomicBoolean changeAmount = new AtomicBoolean(true);

        private final List<String> creditReferences = new CopyOnWriteArrayList<>();

        private final CountDownLatch firstCredit = new CountDownLatch(1);

        CreditReplyFault(MockWallet wallet) throws IOException {
            server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/wallet/", exchange -> forward(wallet.endpoint(), exchange));
            server.start();
        }

        String endpoint() {
            return "http://127.0.0.1:" + server.getAddress().getPort();
        }

        void restoreCreditReplies() {
            changeAmount.set(false);
        }

        boolean awaitCreditReply() throws InterruptedException {
            return firstCredit.await(5, TimeUnit.SECONDS);
        }

        List<String> creditReferences() {
            return List.copyOf(creditReferences);
        }

        private void forward(String endpoint, HttpExchange exchange) throws IOException {
            try (exchange) {
                byte[] requestBody = exchange.getRequestBody().readAllBytes();
                var request = HttpRequest.newBuilder(URI.create(endpoint + exchange.getRequestURI()))
                    .timeout(Duration.ofSeconds(2))
                    .header("Authorization", exchange.getRequestHeaders().getFirst("Authorization"));
                boolean transaction = "POST".equals(exchange.getRequestMethod());
                if (transaction) {
                    request.header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofByteArray(requestBody));
                }
                var response = HTTP.send(request.build(), HttpResponse.BodyHandlers.ofByteArray());
                byte[] body = response.body();
                if (transaction && response.statusCode() == 200) {
                    var sent = json.readTree(requestBody);
                    if ("CREDIT".equals(sent.path("operation").asString())) {
                        creditReferences.add(sent.path("transactionId").asString());
                        if (changeAmount.get()) {
                            var reply = json.readTree(body);
                            var echoed = (ObjectNode) reply.get("transaction");
                            echoed.put("amountMinor", echoed.get("amountMinor").asLong() + 1);
                            body = json.writeValueAsBytes(reply);
                        }
                        firstCredit.countDown();
                    }
                }
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(response.statusCode(), body.length);
                exchange.getResponseBody().write(body);
            }
            catch (InterruptedException error) {
                Thread.currentThread().interrupt();
                throw new IOException("Wallet fixture interrupted", error);
            }
        }

        @Override
        public void close() {
            server.stop(0);
        }

    }

    private static int status(String origin, String path) {
        return HTTP
            .sendAsync(HttpRequest.newBuilder(URI.create(origin + path)).timeout(Duration.ofSeconds(3)).build(),
                    HttpResponse.BodyHandlers.discarding())
            .join()
            .statusCode();
    }

    <T extends Message> T call(MethodDescriptor<?, T> method, String token, Message request) throws Exception {
        return call(method, token, request, "");
    }

    <T extends Message> T call(MethodDescriptor<?, T> method, String token, Message request, String prefix)
            throws Exception {
        boolean connect = OperatorServiceGrpc.SERVICE_NAME.equals(method.getServiceName());
        byte[] body = connect ? JsonFormat.printer().print(request).getBytes(StandardCharsets.UTF_8) : frame(request);
        var builder = HttpRequest.newBuilder(URI.create(endpoint + prefix + "/" + method.getFullMethodName()))
            .timeout(Duration.ofSeconds(14))
            .POST(HttpRequest.BodyPublishers.ofByteArray(body))
            .header("Content-Type", connect ? "application/json" : "application/grpc-web+proto");
        if (connect) {
            builder.header("Connect-Protocol-Version", "1");
        }
        if (token != null) {
            builder.header("Authorization", "Bearer " + token);
        }
        var response = HTTP.send(builder.build(), HttpResponse.BodyHandlers.ofByteArray());
        assertTrue(response.headers().allValues("Set-Cookie").isEmpty());
        if (!connect) {
            assertEquals(200, response.statusCode());
            return readGrpcWeb(method, response.body());
        }
        String json = new String(response.body(), StandardCharsets.UTF_8);
        if (response.statusCode() != 200) {
            var error = Struct.newBuilder();
            JsonFormat.parser().merge(json, error);
            throw Status
                .fromCode(Status.Code.valueOf(error.getFieldsOrThrow("code").getStringValue().toUpperCase(Locale.ROOT)))
                .asRuntimeException();
        }
        return parseJson(method, json);
    }

    @SuppressWarnings("unchecked")
    private static <T extends Message> T parseJson(MethodDescriptor<?, T> method, String json) throws IOException {
        var marshaller = (MethodDescriptor.PrototypeMarshaller<T>) method.getResponseMarshaller();
        var builder = marshaller.getMessagePrototype().newBuilderForType();
        JsonFormat.parser().merge(json, builder);
        return (T) builder.build();
    }

    private static byte[] frame(Message message) {
        byte[] payload = message.toByteArray();
        return ByteBuffer.allocate(5 + payload.length).put((byte) 0).putInt(payload.length).put(payload).array();
    }

    private static <T extends Message> T readGrpcWeb(MethodDescriptor<?, T> method, byte[] body) {
        var buffer = ByteBuffer.wrap(body);
        T message = null;
        while (buffer.hasRemaining()) {
            int type = Byte.toUnsignedInt(buffer.get());
            byte[] payload = new byte[buffer.getInt()];
            buffer.get(payload);
            if (type == 0) {
                message = method.parseResponse(new ByteArrayInputStream(payload));
            }
            else if (type == 0x80) {
                String status = new String(payload, StandardCharsets.US_ASCII).lines()
                    .filter(line -> line.startsWith("grpc-status: "))
                    .findFirst()
                    .orElseThrow();
                int code = Integer.parseInt(status.substring("grpc-status: ".length()));
                if (code != 0) {
                    throw Status.fromCodeValue(code).asRuntimeException();
                }
                return assertNotNullMessage(message);
            }
        }
        throw new AssertionError("gRPC-Web response omitted status trailers");
    }

    private static <T> T assertNotNullMessage(T message) {
        assertNotNull(message, "gRPC-Web response omitted the message frame");
        return message;
    }

    @Override
    public void close() {
        context.close();
    }

    record Engine(String endpoint, Process process) implements AutoCloseable {

        static Engine start(String binary, String databaseUrl, String token, boolean demoEnabled) throws Exception {
            return start(binary, databaseUrl, token, "ENGINE_ADDR", "TUMBLE_DATABASE_URL", "TUMBLE_ENGINE_TOKEN",
                    demoEnabled);
        }

        static Engine startPlinko(String binary, String databaseUrl, String token) throws Exception {
            return start(binary, databaseUrl, token, "PLINKO_ENGINE_ADDR", "PLINKO_DATABASE_URL", "PLINKO_ENGINE_TOKEN",
                    false);
        }

        static Engine startWheel(String binary, String databaseUrl, String token) throws Exception {
            return start(binary, databaseUrl, token, "WHEEL_ENGINE_ADDR", "WHEEL_DATABASE_URL", "WHEEL_ENGINE_TOKEN",
                    false);
        }

        static Engine startShell(String binary, String token) throws Exception {
            return start(binary, "", token, "SHELL_ENGINE_ADDR", "SHELL_DATABASE_URL", "SHELL_ENGINE_TOKEN", false);
        }

        static Engine startMines(String binary, String token) throws Exception {
            return start(binary, "", token, "MINES_ENGINE_ADDR", "MINES_DATABASE_URL", "MINES_ENGINE_TOKEN", false);
        }

        static Engine startSpire(String binary, String token) throws Exception {
            return start(binary, "", token, "SPIRE_ENGINE_ADDR", "SPIRE_DATABASE_URL", "SPIRE_ENGINE_TOKEN", false);
        }

        static Engine startCardGame(String binary, String token, String name) throws Exception {
            return start(binary, "", token, name + "_ENGINE_ADDR", name + "_DATABASE_URL", name + "_ENGINE_TOKEN",
                    true);
        }

        private static Engine start(String binary, String databaseUrl, String token, String addressKey,
                String databaseKey, String tokenKey, boolean demoEnabled) throws Exception {
            int port;
            try (var listener = new ServerSocket(0)) {
                port = listener.getLocalPort();
            }
            String address = "127.0.0.1:" + port;
            var command = new ProcessBuilder(binary).redirectError(ProcessBuilder.Redirect.INHERIT);
            command.environment()
                .putAll(java.util.Map.of("ENGINE_MODE", "sandbox", addressKey, address, databaseKey, databaseUrl,
                        tokenKey, token, "MATH_PROFILE", "", "ENGINE_DEMO_ENABLED", Boolean.toString(demoEnabled)));
            var engine = new Engine("http://" + address, command.start());
            try {
                for (int attempt = 0; attempt < 100 && engine.process.isAlive(); attempt++) {
                    try {
                        if (status(engine.endpoint, "/healthz") == 200) {
                            return engine;
                        }
                    }
                    catch (java.util.concurrent.CompletionException ignored) {
                        // The engine opens its listener after checking its database
                        // schema.
                    }
                    Thread.sleep(50);
                }
                throw new IllegalStateException("Game engine did not start");
            }
            catch (Exception error) {
                engine.close();
                throw error;
            }
        }

        @Override
        public void close() throws InterruptedException {
            process.destroy();
            if (!process.waitFor(3, TimeUnit.SECONDS)) {
                process.destroyForcibly().waitFor();
            }
        }
    }

}
