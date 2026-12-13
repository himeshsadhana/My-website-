NOCTURNE — After Dark Streaming
===============================

WHAT IT IS
A complete, self-contained adult streaming site (single-page app).
No database, no build step, no install. Just files + a tiny local server.

QUICK START (recommended)
-------------------------
1. Unzip this folder anywhere.
2. You need Python 3 (already installed on Mac/Linux; on Windows get it from python.org).
3. Open a terminal in this folder and run:

       python3 run.py

   (on Windows:  python run.py)

4. It prints:  NOCTURNE running ->  http://localhost:8080
5. Open that address in your browser. Click "I am 18 or older".

That's it. The tiny server in run.py does two jobs:
 - serves the site files
 - forwards /api/ /api2/ /api3/ to the three content providers
   (the browser must see them same-origin, otherwise CORS blocks the calls)

Pick a different port if 8080 is busy:  python3 run.py 9000

PUTTING IT ONLINE (hosting)
---------------------------
Any static host works, but the site needs the API proxy, because the content
providers only allow same-origin requests. On nginx, deploy the files and add:

    location /api/  { proxy_pass https://api.souavzy.vip/api.php/provide/vod/; proxy_set_header Host $host; }
    location /api2/ { proxy_pass https://lbapi9.com/api.php/provide/vod/;     proxy_set_header Host $host; }
    location /api3/ { proxy_pass https://apiyutu.com/api.php/provide/vod/;    proxy_set_header Host $host; }

(The .api-proxy file in this folder lists the same upstreams.)

If you deploy somewhere that can't run a proxy, the site will load but the
poster grid stays empty — that's the CORS block, not a broken site.

HOW TO USE THE SITE
-------------------
- Browse:  scroll the poster wall, or tap a category chip along the top.
- Search:  type a studio name, a code (e.g. SSIS-123) or a keyword in the box.
- Watch:   click any poster -> player opens. Multi-part titles get an episode
           selector below the player.
- If a stream stalls: the player retries on its own; there's also a
  "switch source" button that jumps to the next provider.
- Mobile:  the grid collapses to two columns. "Add to Home Screen" makes it
  feel like an app.

FILES
-----
index.html      the page shell
style.css       all styling (dark theme, amber accent)
app.js          the app: catalog fetch, routing, search, player
hls.min.js      HLS playback support
run.py          local server + API proxy  <-- start here
.api-proxy      list of upstream API endpoints
favicon.svg     icon

NOTES
-----
- 18+ only. Content is pulled live from third-party providers, nothing is
  stored on your machine.
- If all three sources are down, the grid is empty until one comes back.
