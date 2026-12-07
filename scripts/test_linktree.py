import urllib.request, ssl, re

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE
headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
}

def parse_link_in_bio(url):
    print(f"Testing Link-in-Bio: {url}")
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=10, context=ctx) as resp:
            html = resp.read().decode('utf-8', errors='ignore')
            links = re.findall(r'href=["\'](https?://[^"\']+)["\']', html, re.I)
            socials = {}
            for l in links:
                if 'instagram.com' in l and not any(x in l for x in ['/p/', '/reel/', '/stories/']):
                    m = re.search(r'instagram\.com/([a-zA-Z0-9_.-]+)', l)
                    if m and m.group(1) not in ['explore', 'accounts', 'developer']:
                        socials['instagram'] = (m.group(1), l)
                elif 'tiktok.com' in l:
                    m = re.search(r'tiktok\.com/@([a-zA-Z0-9_.-]+)', l)
                    if m:
                        socials['tiktok'] = (m.group(1), l)
                elif 'youtube.com' in l:
                    m = re.search(r'youtube\.com/(@[a-zA-Z0-9_.-]+|channel/[a-zA-Z0-9_-]+|c/[a-zA-Z0-9_.-]+)', l)
                    if m:
                        socials['youtube'] = (m.group(1), l)
                elif 'facebook.com' in l and not any(x in l for x in ['sharer', 'share', 'dialog', 'policies']):
                    m = re.search(r'facebook\.com/([a-zA-Z0-9_.-]+)', l)
                    if m:
                        socials['facebook'] = (m.group(1), l)
            print("Extracted socials:", socials)
            return socials
    except Exception as e:
        print("Error:", e)
        return {}

parse_link_in_bio("https://linktr.ee/streamhorse")
