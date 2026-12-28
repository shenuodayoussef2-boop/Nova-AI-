// عميل HTTP لـ Java 11+: GET JSON بمهلة وإعادة محاولة
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

public class ApiClient {
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public String getJson(String url, int tries) throws Exception {
        Exception last = null;
        for (int attempt = 0; attempt < tries; attempt++) {
            try {
                HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                        .timeout(Duration.ofSeconds(15))
                        .header("Accept", "application/json")
                        .GET().build();
                HttpResponse<String> res = client.send(req, HttpResponse.BodyHandlers.ofString());
                if (res.statusCode() >= 400) throw new IllegalStateException("خطأ " + res.statusCode());
                return res.body();
            } catch (Exception e) {
                last = e;
                Thread.sleep(500L * (attempt + 1));
            }
        }
        throw new IllegalStateException("فشل الطلب", last);
    }
}
