# سحب بيانات من صفحة: requests + BeautifulSoup مع مهلة وإعادة محاولة
import time
import requests
from bs4 import BeautifulSoup

HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; YoviaBot/1.0)"}


def fetch_html(url, tries=3, timeout=12):
    last = None
    for attempt in range(tries):
        try:
            r = requests.get(url, headers=HEADERS, timeout=timeout)
            r.raise_for_status()
            return r.text
        except requests.RequestException as exc:
            last = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"فشل تحميل الصفحة: {last}")


def extract_products(url):
    soup = BeautifulSoup(fetch_html(url), "html.parser")
    out = []
    for card in soup.select(".product"):
        name = card.select_one(".name")
        if not name:
            continue
        price = card.select_one(".price")
        out.append({"name": name.get_text(strip=True), "price": price.get_text(strip=True) if price else None})
    return out
