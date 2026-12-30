# GST documents

Two official notifications, English pages only, cut from the Gazette of India:

| File | What it is | Full document |
| --- | --- | --- |
| `notification-9-2025-rates.pdf` | GST rates for goods, dated 17 Sep 2025 | https://egazette.gov.in/WriteReadData/2025/266209.pdf (pages 76-127) |
| `notification-10-2025-exempt.pdf` | Goods with no GST, dated 17 Sep 2025 | https://egazette.gov.in/WriteReadData/2025/266210.pdf (pages 16-22) |

`ingest.py` reads them and fills the `gst_chunks` table.

**Known gap:** tobacco and pan masala rates changed on 1 Feb 2026, so those entries are left out.
The app then says "not in my documents", which is better than an old rate.
Entry 237 (organic fertiliser) was reworded from 1 Nov 2026, so it is left out too.
