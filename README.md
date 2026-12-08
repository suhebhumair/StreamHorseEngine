# StreamHorse Engine

StreamHorse Engine is StreamHorseTV's local-first hub for managing creators, equestrian partners, weekly **StreamHorse World** YouTube curation, blog publishing, and verified first-party owned-channel analytics.

---

## 1. What StreamHorse Engine Does

Inside the app, you switch between three main workspaces at the top of the screen (plus **Blog Studio**):

1. **Network CRM:**
   - **Creator & Partner Roster:** Track active equestrian creators and legacy partners through the recruitment funnel (*Reach Out*, *Need 1st Call*, *Missed Call*, *Call Done*, *Terms Sent*, *Fully Completed*, *Signed Exclusive*, and *12-Question Brand Survey*).
   - **Greater Business Archive:** Browse equestrian organizations, brands, tack retailers, and associations with **Official Website**, **Web Authority (`0–100`)**, and **Monthly Pageviews**.
   - **Discover New Creators:** Review vetted new creator candidates across Instagram, TikTok, and YouTube and click **Approve** or **Dismiss**.

2. **YouTube Studio (10 Worlds):**
   - Weekly video curation organized across the **10 StreamHorse Worlds** in exact order:
     **`Life`, `Compete`, `Fun`, `Work`, `Adventure`, `Train`, `Breed`, `Art`, `Heal`, `Purpose`**.
   - Maintains a **60% Trusted / 40% Discovery** split with 5 videos per channel.
   - Star your top pick in each World, then click **Generate 11 Articles & AI Script** to open **Blog Studio** (1 overarching roundup + 10 World-specific articles + 1 five-minute AI host script).
   - Use **Copy for GoDaddy** to paste formatted headings, bold text, bullet lists, and clickable links directly into GoDaddy's visual blog editor with zero raw HTML.

3. **Audience & KPIs:**
   - Direct, read-only, verified-owner OAuth analytics across StreamHorse's 7 owned channels: **Facebook, Instagram, Threads, YouTube, TikTok, LinkedIn, and X**.
   - Aggregates **Total Verified Following**, **30-Day Impressions & Reach**, **Verified 35–44 Audience** headcount, **LinkedIn & X Owned Performance**, **LinkedIn B2B Demographics** (Industry, Job Function, Seniority), and 1-click **Export Sponsor Report (CSV)**.
   - Never uses public scraping—only official authenticated Page/Channel Admin OAuth tokens.

---

## 2. How to Copy & Install From GitHub (Simple Click Process — Zero Coding Required)

### Step 1: One-Time Prerequisite — Install Node.js (LTS)
1. Go to **[https://nodejs.org/](https://nodejs.org/)** in your web browser.
2. Click the green button to download the **LTS** (Long Term Support) installer for Windows or Mac.
3. Open the downloaded installer and click **Next -> Next -> Finish** using the default settings.

### Step 2: Download StreamHorse Engine From GitHub
1. Open this repository page on GitHub in your browser.
2. Click the green **`<> Code`** button near the top right of the file list.
3. Click **`Download ZIP`**.
4. Open your **Downloads** folder, **right-click** the downloaded `.zip` file, and click **`Extract All...`** (choose a clean folder such as `Documents\StreamHorseEngine`).
   - *Optional for easy 1-click future updates:* You can also install **GitHub Desktop**, click **File -> Clone Repository**, and later click **Fetch origin / Pull** whenever an update is pushed.

### Step 3: Double-Click to Launch
1. Open the extracted `StreamHorseEngine` folder.
2. **Windows:** Double-click **`StreamHorse Engine.bat`**.
   - *(Mac: Double-click `Launch_StreamHorse.command`.)*
3. **First-time setup is automatic:** If this is your first run, the launcher prints `First-time setup: installing packages... this only happens once` and automatically copies `backend/.env.example` into `backend/.env`. This takes about **1 minute**.
4. Once ready, your web browser opens automatically to **`http://localhost:5173`**.
   - Keep the terminal/PowerShell windows open while you work. To stop the app cleanly on Windows, close those windows or double-click **`Stop-StreamHorse.bat`**.

### Step 4: Adding API Keys Later (Notepad — No Coding Needed)
StreamHorse Engine boots immediately out of the box without any keys. When you are ready to enable AI drafting or O&O channel connections:
1. Open the `backend` folder inside your StreamHorse Engine folder.
2. Right-click **`.env`** -> **Open with -> Notepad**.
3. Paste your key after the `=` sign (for example, `GEMINI_API_KEY=your_key_here`), press **Ctrl+S** to save, and restart **`StreamHorse Engine.bat`**.

---

## 3. Daily Team Workflows (Step-by-Step)

### Network CRM
1. Choose your view at the top left: **Creator & Partner Roster** (active creators & partners) or **Greater Business Archive** (brands & organizations).
2. Filter by **Live Social Status** (`All`, `Needs Review`, `Broken`, `Complete Verification`), **Location** (or one-click hub pills like *Long Island*, *Wellington*, *Lexington*, *Ocala*, *London*), and **Min Following**.
3. Use **Funnel** pills to track outreach progress, or click **Manage / Funnel** on any row to edit handles, verify links live, fill in the 12-Question Brand Survey, or enable **Manual Lock** (so sheet syncs never overwrite your manual edits).
4. Click **Discover New Creators** (top right) to review new Instagram, TikTok, and YouTube candidates and approve vetted creators into *Reach Out*.

### YouTube Studio (10 Worlds)
1. Review the 5 queued videos in each of the **10 StreamHorse Worlds** (`Life, Compete, Fun, Work, Adventure, Train, Breed, Art, Heal, Purpose`).
2. Click the **Star** icon on your favorite video in each World (or **Swap** to pull another candidate from the pool).
3. Click **Generate 11 Articles & AI Script** to open **Blog Studio**.
4. Inside **Blog Studio**:
   - Switch between **Top 10 Picks Refresh**, **10 World Blogs**, and **5-Min AI Show Script**.
   - Toggle between **Ranked Countdown** and **Unranked Spotlight** (*in no particular order*).
   - Click **Copy for GoDaddy**, open GoDaddy's visual blog editor, and press **Ctrl+V** (or **Cmd+V** on Mac). Headings, bold text, bullet lists, and clickable links paste cleanly with zero HTML editing.

### Audience & KPIs (Owned Channels OAuth)
- **Thomas's 1-Time Corporate Setup:**
  1. Complete **Meta Business Verification** (`streamhorse.tv` + LLC/EIN) in Meta Business Manager for Facebook, Instagram, and Threads Insights.
  2. Approve StreamHorse's **LinkedIn** & **TikTok Business** developer apps.
  3. Add a company card in the **X Developer Console** (`~$0.001/post` for owned tweet analytics).
  4. Enable **YouTube Analytics API** & **Gemini** inside StreamHorse's Google Cloud Project.
- **Lewis's 10-Minute Admin Login:**
  1. Confirm you have Business/Company Page admin access on all 7 StreamHorse accounts.
  2. Open **Audience & KPIs**, click **Connect** on each platform card, and approve read-only Insights (no password sharing required).
  3. Click **Sync Connected Channels** anytime to update metrics, or **Export Sponsor Report (CSV)** for media kits.
  4. Click **Reconnect** every 60 days whenever Meta or LinkedIn shows an *Expiring Soon* countdown.

---

## 4. Remote Tablet Access (Free via ngrok)

Need to share StreamHorse Engine with Lewis's tablet while it runs on Thomas's Windows laptop? You can expose the app over a single secure HTTPS link for free using **ngrok**—no servers, port-forwarding, or paid hosting required.

### One-Time Setup on Thomas's Laptop (~5 minutes)
1. Go to **[https://ngrok.com/](https://ngrok.com/)** and create a free account.
2. Download **ngrok for Windows** from **[https://ngrok.com/download](https://ngrok.com/download)** and install it (or unzip `ngrok.exe` into a folder in your Windows `PATH`, such as `C:\Windows\System32` or a `ngrok` folder added to PATH).
3. In your ngrok dashboard, copy your personal authtoken command:
   ```text
   ngrok config add-authtoken <your_token_here>
   ```
   Open **Command Prompt** (`cmd`), paste that command once, and press **Enter**.
4. **Free plan note:** ngrok's free plan automatically assigns **one permanent HTTPS link** (e.g., `https://your-name.ngrok-free.dev`) that **stays the same every time you restart**—no paid plan required. It includes **20,000 requests/month** and **1 GB transfer/month**, which is plenty for daily team use.

### How to Share With Lewis's Tablet Anytime
1. First, double-click **`StreamHorse Engine.bat`** and wait until the app opens on Thomas's laptop.
2. Next, double-click **`Start_Remote_Tablet_Access.bat`**.
3. Copy the `https://....ngrok-free.dev` link shown in that window and send it to Lewis.
   - *Tip:* Lewis can bookmark that link or **Add to Home Screen** on his tablet so it opens like an app (the URL stays the same every session).
4. **First-time weekly "Visit Site" screen:** The first time Lewis opens the link each week, ngrok shows a blue **"Visit Site"** button. This is a normal one-time security notice on ngrok's free plan—tapping **Visit Site** loads StreamHorse Engine and hides the notice for 7 days.
5. **Keeping access active / turning it off:** Thomas's laptop must stay awake and **`Start_Remote_Tablet_Access.bat`** must stay open while Lewis is using the app. Closing the `Start_Remote_Tablet_Access.bat` window immediately turns off external tablet access.

### Note on Connecting OAuth Accounts
- For **Audience & KPIs**, we recommend connecting your **YouTube, Meta (Facebook/Instagram/Threads), LinkedIn, TikTok, and X** admin accounts directly on Thomas's laptop first (via `http://localhost:5173`), because OAuth providers check exact callback URLs.
- Once connected on Thomas's laptop, Lewis can view all metrics, switch workspaces, export sponsor CSV reports, and click **Sync Connected Channels** freely from his tablet.

---

## 5. How to Give Feedback or Report Bugs on GitHub (No Coding Needed)

1. Open this repository on GitHub in your browser.
2. Click the **`Issues`** tab near the top of the page.
3. Click the green **`New issue`** button.
4. Click **`Get started`** next to **"Report a Bug or Share Feedback"**.
5. Fill in the short prompts (which tab you were on, what happened vs. what you expected), **drag and drop a screenshot** directly into the text box if helpful, and click **`Submit new issue`**.
6. **Checking status & updates:**
   - Open an issue anytime to reply with extra details.
   - When an issue is marked **Closed**, it has been fixed—either download the latest ZIP again (Step 2) or click **Pull origin** in GitHub Desktop.

---

## 6. Data Safety, Backups & Troubleshooting

- **Database Location:** All CRM, YouTube Studio, and O&O Analytics snapshot data lives locally in `backend/data/network.db` (SQLite WAL mode). If you ever download a fresh ZIP copy of the app, keep a copy of your existing `backend/data/network.db` file and drop it into `backend/data/` in the new folder.
- **Automated & Manual Backups:** Weekly cohort backups are saved in `backend/backups/` and can also be exported or merged across devices from **Data & Admin -> Backups & USB Sync**.
- **Manual Lock Protection:** Any record with **Manual Lock** enabled is protected from being overwritten during Google Sheet syncs.
- **AI Fallback Resilience:** If `GEMINI_API_KEY` is missing or temporarily rate-limited, **Blog Studio** automatically falls back to grounded editorial templates so weekly publishing never stalls.
- **Port Already in Use:** If the app says port `5000` or `5173` is busy, double-click **`Stop-StreamHorse.bat`** and then double-click **`StreamHorse Engine.bat`** again.
- **Tutorial & Metric Transparency:** Click the **`Tutorial`** button in the top bar anytime for a plain-English breakdown of **Web Authority (`0–100`)**, **Monthly Pageviews & Impressions**, and **Verification Statuses**.
