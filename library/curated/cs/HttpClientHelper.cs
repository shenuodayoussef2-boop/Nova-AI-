// عميل HTTP لـ .NET: مهلة + إعادة محاولة + قراءة JSON
using System;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

public static class Http
{
    private static readonly HttpClient Client = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };

    public static async Task<T?> GetJsonAsync<T>(string url, int tries = 3, CancellationToken ct = default)
    {
        Exception? last = null;
        for (var attempt = 0; attempt < tries; attempt++)
        {
            try
            {
                using var res = await Client.GetAsync(url, ct);
                res.EnsureSuccessStatusCode();
                var json = await res.Content.ReadAsStringAsync(ct);
                return JsonSerializer.Deserialize<T>(json, new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
            {
                last = ex;
                await Task.Delay(500 * (attempt + 1), ct);
            }
        }
        throw new InvalidOperationException("فشل الطلب بعد كل المحاولات", last);
    }
}
