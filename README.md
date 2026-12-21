# SmartStore: MERN E-Commerce with a Neural Recommender

![CI](https://github.com/sathvik1907/smart-store/actions/workflows/ci.yml/badge.svg)

A full-stack online fashion store (**React, Express, MongoDB**) paired with a **PyTorch-trained** two-tower recommender, **ONNX ResNet50** visual search, structured natural-language search, multi-currency pricing, customer reviews, and an admin dashboard with demand & A/B testing analytics. Built on 6,000 real H&M products.

## Table of Contents

- [Architecture](#architecture)
- [Storefront, Checkout & Admin Features](#storefront-checkout--admin-features)
- [API Overview](#api-overview)
- [Data and Evaluation Setup](#data-and-evaluation-setup)
- [Offline Results](#results-test-set-3295-users-k--12)
- [Explainable Recommendations](#explainable-recommendations)
- [Image Similarity](#image-similarity)
- [Visual Search by Photo](#visual-search-by-photo)
- [Complete the Look](#complete-the-look)
- [Online A/B Testing](#ab-testing)
- [Tests](#tests)
- [Run It Locally](#run-it-locally)
- [Project Structure](#project-structure)
- [Known Limitations](#known-limitations)

---

## Architecture

```mermaid
flowchart LR
  B[React + Vite Client] --> E[Express API]
  E --> M[(MongoDB)]
  E -->|history / image, 1.5 s timeout| F[FastAPI ML Service]
  F --> A[(NumPy & ONNX Artifacts)]
  E -.->|popularity fallback if ML is down| M
```

- **Express (`server/`)** handles JWT authentication, role-based access (`buyer` / `admin`), catalog CRUD, reviews, orders, structured search, event tracking, demand analytics, and A/B test aggregation. If the ML service is unavailable or slow, it falls back to popular items so the storefront never breaks.
- **FastAPI (`ml/`)** loads exported NumPy arrays and an ONNX ResNet50 model (no PyTorch required at serving time) to serve `/recommend`, `/similar/{id}`, `/look/{id}`, and `/visual-search`.
- **Offline Training (`ml/`)** runs in PyTorch. Parity tests verify that the NumPy scorer returns the exact same top-12 lists as PyTorch (300/300) and that ONNX image embeddings match stored PyTorch vectors (cosine > 0.999).

---

## Storefront, Checkout & Admin Features

### Editorial Boutique UI & UX
- Warm alabaster palette (`#fbfbfa`) with deep ink (`#111111`), warm bronze accents (`#6f4e37`), **Newsreader** serif headings, and **Inter** sans body copy.
- Responsive catalog grid with instant **Added** cart confirmation, horizontal scroll controls on recommendation carousels, collapsible product FAQs, automatic scroll-to-top on navigation, and a styled 404 page.

### Multi-Currency Pricing & Currency-Aware Search
- Dynamic navbar currency switcher supporting **INR (`₹`, default)**, **USD (`$`)**, **EUR (`€`)**, **GBP (`£`)**, and **JPY (`¥`)**, persisted in `localStorage`.
- Catalog prices, min/max price filters, order summaries, and natural-language search queries (e.g., `"black trousers under 3000"` or `"under ₹3000"`) automatically convert against base USD catalog prices.

### Shopping Bag, Sizing & Checkout
- **Guest-friendly persistent bag:** Shoppers can browse and add items without logging in; cart state persists in `localStorage` across refreshes and redirects back to `/cart` after login or sign-up.
- **Apparel Size Selector:** Garments support `XS`–`XL` sizing (accessories default to `One Size`), tracked as distinct cart lines and saved onto orders.
- **Checkout Flow:** Collects recipient delivery address and payment method (`UPI`, `Card`, `Cash on Delivery`) and displays live order history and status updates on `/orders`.

### Customer Reviews & Star Ratings
- Logged-in users can submit or update a 1–5 star rating (unselected by default with hover preview) and written review per product.
- Live average ratings and review counts display on product cards and detail pages, with automatic **Verified purchase** badges for customers who ordered the item.

### Admin Dashboard (`/admin`) & Store Analytics (`/admin/analytics`)
- **Customer Orders Tab:** View all incoming orders across customers with buyer contact info, shipping address, payment method, gross revenue summary, and live order status management (`placed` → `paid` → `shipped` → `delivered` / `cancelled`).
- **Catalog Management Tab:** Full product CRUD—search the catalog, create new products, edit existing listings, and delete items.
- **Product Demand Analytics:** Aggregates total product views, active orders, gross revenue, top-ordered products, and most-viewed products directly from MongoDB `Order` and `Event` collections.
- **A/B Test Dashboard:** Live statistical comparison of the neural recommender vs. popularity baseline (real and simulated traffic modes).

---

## API Overview

| Area | Endpoints | Access |
|---|---|---|
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Public / Auth |
| **Products** | `GET /api/products`, `GET /api/products/categories`, `GET /api/products/:id` | Public |
| **Admin Catalog** | `POST /api/products`, `PUT /api/products/:id`, `DELETE /api/products/:id` | Admin |
| **Reviews** | `GET /api/products/:id/reviews`, `POST /api/products/:id/reviews` | Public / Auth |
| **Orders** | `POST /api/orders`, `GET /api/orders/mine`, `GET /api/orders`, `PATCH /api/orders/:id/status` | Auth / Admin |
| **Search & Visual** | `GET /api/search?q=...&rate=...`, `POST /api/visual-search` | Public |
| **Recommendations** | `GET /api/recommendations`, `GET /api/products/:id/similar`, `GET /api/products/:id/look` | Public / Optional Auth |
| **Events & Analytics** | `POST /api/events`, `GET /api/events/stats`, `GET /api/events/demand`, `GET /api/events/ab` | Public / Admin |

---

## Data and Evaluation Setup

- **Dataset:** H&M Personalized Fashion Recommendations (Kaggle) — 6,000 products, 206,426 purchases, 25,810 users (July 1 to Sept 22, 2020). Density 0.13%.
- **Time-based split:** train up to Sept 8, validation Sept 9–15, test Sept 16–22. No random splitting, so there is no time leakage.
- Metrics ($K = 12$) are implemented from scratch and covered by unit tests with hand-computed values.
- Models are chosen on validation; test is scored once per final configuration.
- Test users are users who also appear in the training data (3,295 users). Brand-new users are handled by a popularity fallback.

## Results (test set, 3,295 users, K = 12)

| Model | Recall@12 | NDCG@12 | MAP@12 | Hit@12 |
|---|---|---|---|---|
| Popularity (all time) | 0.0161 | 0.0104 | 0.0058 | 3.95% |
| Popularity (last 7 days) | 0.0306 | 0.0187 | 0.0105 | 7.2% |
| Item-item "bought together" | 0.0535 | 0.0298 | 0.0177 | 8.9% |
| Two-tower, user-ID embedding | 0.0578 | 0.0363 | 0.0242 | 9.5% |
| **Two-tower, history-based (served)** | **0.0538 ± 0.0012** | **0.0347 ± 0.0007** | **0.0234 ± 0.0004** | **9.2%** |

How to read this:

- The served history-based model **ties item-item on Recall (0.0538 vs 0.0535)** and ranks better: **NDCG +16%** and **MAP +32%**. With ~3,300 users, a Recall gap of 0.004 is within noise.
- The user-ID model scores slightly higher, but it cannot serve users who were not in training, so the history-based model is the one deployed.
- Adding item content features (category, price, recency) did not help on validation (0.0631 vs 0.0659 for ID-only).
- Hyperparameters were chosen on validation only (final run: dim 128, temperature 0.2). A dim-256 variant scored slightly higher on validation (0.0634 vs 0.0607) but was within noise, so the smaller model was kept.

### Debugging Story

The first history-based model scored only **Recall@12 0.0264** on test, about half of item-item. Two fixes:

1. **Same-day leakage:** in training, other items from the target's own basket were in the user's history. Fixed by using only items bought strictly before the target day.
2. **Untied embeddings:** history items and target items used separate embedding tables. Sharing one table raised validation Recall from 0.0335 to 0.0612.

---

## Explainable Recommendations

Each recommended item carries a reason. Because the history-based model scores a candidate item as a sum over the user's history items, the score decomposes exactly into one contribution per history item. The reason names the history item with the largest contribution (*"Based on your interest in ..."*). Tests recompute this independently and verify that contributions sum to the model score. Popularity fallbacks are labelled as popular rather than dressed up as personalised. The explanation states which history item the model is most aligned with, not that this item caused the recommendation.

---

## Image Similarity

ResNet50 embeddings (2048-d) of 5,992 product photos. Quality check: the top-5 image neighbours of a product share its metadata label far more often than chance.

| Label | Top-5 neighbours match | Chance |
|---|---|---|
| Product type | 68.2% | 5.8% |
| Product group | 85.5% | 21.8% |
| Colour | 41.1% | 12.5% |

---

## Visual Search by Photo

Users can upload a photo (or try sample garments) on `/visual` to retrieve visually similar catalog items. An ImageNet-pretrained ResNet50 (classifier removed) is exported to ONNX and served with ONNX Runtime so PyTorch is not needed at serving time. The uploaded photo's 2048-d embedding is matched by cosine similarity against the 5,992 precomputed catalog embeddings.

- **Uploads:** JPEG, PNG, or WebP up to 5 MB and 25 megapixels; EXIF rotation applied and transparency flattened onto white. Photos are processed in memory and never stored. Endpoint is rate limited.
- **Preprocessing parity:** Serving uses a Pillow/NumPy re-implementation of `torchvision` transforms. Tests verify parity across image shapes and confirm ONNX embeddings match stored PyTorch vectors (cosine > 0.999).
- **Model export:** The ONNX model (~94 MB) is excluded from Git. Generate it with `python ml/export_onnx.py`.

### Robustness (`python ml/eval_visual.py`)

400 catalog photos were queried after synthetic distortions against all 5,992 photos ("Same product type" = share of top-5 other results matching the query's product type; chance ≈ 6%).

| Query variant | Original is top-1 | Original in top-10 | Same product type |
|---|---|---|---|
| Same photo | 100.0% | 100.0% | 68.1% |
| Crop to 60–85% | 74.5% | 92.0% | 56.2% |
| JPEG q30, half size | 65.5% | 85.5% | 57.6% |
| Brightness/contrast | 93.8% | 95.5% | 64.7% |
| Mirrored | 100.0% | 100.0% | 68.4% |
| Product on coloured background | 60.8% | 85.5% | 55.7% |
| All combined | 25.2% | 50.2% | 40.9% |

*Limits:* These are synthetic distortions of studio photos rather than real user photos, from one random sample of 400 queries. There is no clothing detector on uploads, and busy backgrounds or people reduce match quality. CPU latency was ~25–65 ms per query on a laptop.

---

## Complete the Look

Product pages display complementary outfit pieces based on co-purchase counts (same user, same day) restricted to complementary categories (upper body ↔ lower body/shoes/accessories/bags; full body ↔ shoes/accessories/bags). Categories without a rule (underwear, swimwear, socks/tights, nightwear) show no row. Items with fewer than 12 basket-backed partners backfill from recently popular complementary items and label them *"Popular with this kind of item"* instead of *"Often bought together"* (83.3% of exported slots are basket-backed).

Co-purchase counts are divided by $\sqrt{n_i \cdot n_j} + c$. On validation, Recall@8 rose with shrinkage constant $c$ (0.0551 at 0, 0.0586 at 10, 0.0624 at 100) and plateaued from ~100 upwards; $c = 100$ was selected.

| Week | Anchors | Co-purchase Hit@8 | Co-purchase Recall@8 | Popular-in-category Hit@8 | Popular-in-category Recall@8 |
|---|---|---|---|---|---|
| Validation | 5,626 | 0.1047 | 0.0624 | 0.0754 | 0.0374 |
| Test | 5,282 | 0.0933 | 0.0585 | 0.1000 | 0.0515 |

*Note:* Co-purchase beat the category-popularity baseline on validation, but on the test week the Recall advantage was small (0.0585 vs 0.0515) and the baseline had higher Hit@8. Because the shrinkage constant was updated from 10 to 100 after a wider validation sweep, the test set was scored more than once, and evidence beyond popularity remains modest.

---

## A/B Testing

Sessions are split 50/50 via sticky hash between the neural recommender and the popularity baseline. Impressions and clicks are logged with the assigned arm. The dashboard compares the share of sessions with at least one click using a two-proportion z-test and 95% confidence interval (unit of analysis = session, since impressions within a session are not independent). Only warm sessions (with history) are compared, since cold sessions receive popular items in both arms.

**Important:** Because the store has no live shopper traffic, the dashboard is demonstrated with simulated sessions (clearly labelled in the UI). Recommendations come from the real model, while clicks are generated from an assumed behaviour model. The simulated result (**46.8% vs 25.1%, +21.7 pts, 95% CI 12.6 to 30.9**) validates the experimentation pipeline—it is **not evidence that the model wins with real shoppers**.

---

## Tests

- **`ml/tests`:** 50 pytest tests covering metrics, time split, same-day leakage fix, recommendation explanations, Complete the Look, structured-search attributes, visual search preprocessing/ONNX parity, and FastAPI service contracts.
- **`server/tests`:** 55+ tests covering API integration and query parser unit tests (auth and roles, server-side order pricing, validation and rate limits, event rules, A/B endpoints, explanations, Complete the Look, structured search, and visual search).

---

## Run It Locally

**Requirements:** Node.js 20+, Python 3.10+, MongoDB running on `127.0.0.1:27017`.

```powershell
# 1. API Server
cd server
npm install
# Create server/.env (see below)
npm run seed        # uses data/products.csv, or seeds 300 placeholder items if absent
npm run dev

# 2. ML Service
cd ml
python -m venv venv ; venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn service:app --port 8000

# 3. Frontend Client
cd client
npm install
npm run dev
```

### Environment Variables (`server/.env`)

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/smartstore
JWT_SECRET=use_a_long_random_string_at_least_16_chars
CLIENT_ORIGIN=http://localhost:5173
IMAGES_DIR=C:/smartstore-data/images
```

The seed script creates an admin account (`admin@store.com` / `admin123`). **Change these credentials before any public deployment.**

### Rebuilding Data & Model Artifacts

Large dataset files and images are excluded from Git. To rebuild locally:

1. Download `articles.csv` and `transactions_train.csv` from the Kaggle H&M competition into `data/`.
2. Run `python ml/prepare_data.py` to generate `data/products.csv` and `data/interactions.csv`.
3. Place product photos in `IMAGES_DIR` (defaults to `C:/smartstore-data/images`). Without them, the storefront gracefully displays placeholders.
4. Trained artifacts live in `ml/artifacts/`. To retrain:
   ```bash
   python ml/twotower_hist.py --dim 128 --temp 0.2 --tie --seeds 3 --test --export
   python ml/export_onnx.py
   ```

---

## Project Structure

```text
smart-store/
├── client/   # React 19 + Vite + Tailwind CSS storefront, multi-currency, reviews, admin UI
├── server/   # Express API, Mongoose models (User, Product, Review, Order, Event), tests
└── ml/       # Data prep, baselines, PyTorch two-tower model, ResNet50 ONNX visual search, FastAPI service, pytest suite
```

---

## Known Limitations

- Event endpoints are rate limited but not cryptographically signed, so a determined client could submit synthetic clicks.
- Online A/B results are simulated due to lack of live traffic.
- Checkout uses a mock payment selector (`UPI`, `Card`, `COD`) rather than a live payment gateway.
- Catalog and interactions are a 6,000-item sample of the H&M Kaggle dataset; this project is for demonstration only and is not affiliated with H&M.
