# SmartStore: MERN e-commerce with a neural recommender

![CI](https://github.com/sathvik1907/smart-store/actions/workflows/ci.yml/badge.svg)

A full-stack online fashion store (React, Express, MongoDB) with a PyTorch-trained two-tower recommender, image-based "More like this", event tracking and an A/B testing dashboard. Built on 6,000 real H&M products.

## Architecture

```mermaid
flowchart LR
  B[React client] --> E[Express API]
  E --> M[(MongoDB)]
  E -->|history, 1.5 s timeout| F[FastAPI ML service]
  F --> A[(numpy model artifacts)]
  E -.->|fallback if ML is down| M
```

- **Express** handles auth (JWT), products, orders, events, recommendations and A/B analytics. If the ML service is down or slow, it falls back to popular items, so the store never breaks.
- **FastAPI** loads exported numpy arrays (no PyTorch needed at serving time) and serves `/recommend` and `/similar/{id}`.
- **Training** happens offline in `ml/` with PyTorch. A parity test checks that the numpy scorer returns the same top-12 lists as PyTorch (300/300).

## Data and evaluation setup

- H&M Personalized Fashion Recommendations (Kaggle): 6,000 products, 206,426 purchases, 25,810 users (July 1 to Sept 22, 2020). Density 0.13%.
- **Time-based split:** train up to Sept 8, validation Sept 9-15, test Sept 16-22. No random splitting, so there is no time leakage.
- Metrics (K = 12) are implemented from scratch and covered by unit tests with hand-computed values.
- Models are chosen on validation. Test is scored once per final configuration.
- Test users are users who also appear in the training data (3,295 users). Brand-new users are handled by a popularity fallback.

## Results (test set, 3,295 users, K = 12)

| Model | Recall@12 | NDCG@12 | MAP@12 | Hit@12 |
|---|---|---|---|---|
| Popularity (all time) | 0.0161 | 0.0104 | 0.0058 | 3.95% |
| Popularity (last 7 days) | 0.0306 | 0.0187 | 0.0105 | 7.2% |
| Item-item "bought together" | 0.0535 | 0.0298 | 0.0177 | 8.9% |
| Two-tower, user-ID embedding | 0.0578 | 0.0363 | 0.0242 | 9.5% |
| **Two-tower, history-based (served)** | 0.0538 +/- 0.0012 | 0.0347 +/- 0.0007 | 0.0234 +/- 0.0004 | 9.2% |

How to read this:

- The served history-based model **ties item-item on Recall (0.0538 vs 0.0535)** and ranks better: NDCG +16% and MAP +32%. With about 3,300 users, a Recall gap of 0.004 is within noise.
- The user-ID model scores slightly higher, but it cannot serve users who were not in training, so the history-based model is the one deployed.
- Adding item content features (category, price, recency) did not help on validation (0.0631 vs 0.0659 for ID-only).
- Hyperparameters were chosen on validation only. The final run used dim 128 and temperature 0.2. A dim-256 variant scored slightly higher on validation (0.0634 vs 0.0607) but was within noise, so the smaller model was kept.

### Debugging story

The first history-based model scored only **Recall@12 0.0264** on test, about half of item-item. Two fixes:

1. **Same-day leakage:** in training, other items from the target's own basket were in the user's history. Fixed by using only items bought strictly before the target day.
2. **Untied embeddings:** history items and target items used separate embedding tables. Sharing one table raised validation Recall from 0.0335 to 0.0612.

## Explainable recommendations

Each recommended item carries a reason. The history-based model scores an item as a sum over the user's history items, so the score splits exactly into one contribution per history item. The reason names the history item with the largest contribution ("Based on your interest in ..."). Tests recompute this independently and check that the contributions add up to the model score. Popularity fallbacks are labelled as popular, not dressed up as personalised. The explanation says which history item the model is most aligned with, not that this item caused the recommendation. The A/B test now compares model plus explanation against popularity plus label.

## Image similarity

ResNet50 embeddings (2048-d) of 5,992 product photos. Quality check: the top-5 image neighbours of a product share its metadata label far more often than chance.

| Label | Top-5 neighbours match | Chance |
|---|---|---|
| Product type | 68.2% | 5.8% |
| Product group | 85.5% | 21.8% |
| Colour | 41.1% | 12.5% |

## A/B testing

Sessions are split 50/50 (sticky hash) between the neural model and the popularity baseline. Impressions and clicks are logged with the arm. The dashboard compares the share of sessions with at least one click (a two-proportion z-test with a 95% confidence interval), because impressions within a session are not independent. Only sessions with history count, since both arms show the same popular items to cold sessions.

**Important:** the store has no real traffic, so the dashboard was demonstrated with simulated sessions (labeled in the UI). Recommendations were real, but clicks came from an assumed behaviour model. The simulated result (46.8% vs 25.1%, +21.7 points, 95% CI 12.6 to 30.9) shows the pipeline works. It is **not evidence that the model wins with real shoppers**.

## Visual search by photo

Users can upload a photo and get catalog items that look similar. The model is an ImageNet-pretrained ResNet50 (not fine-tuned on fashion) with its classifier removed, exported to ONNX and served with ONNX Runtime, so the ML service does not need PyTorch at serving time. The uploaded photo's 2048-d embedding is compared by cosine similarity with the precomputed embeddings of the 5,992 catalog photos.

- Uploads: JPEG, PNG or WebP, up to 5 MB and 25 megapixels, EXIF rotation applied, transparency flattened onto white. Photos are processed in memory and not stored. The endpoint is rate limited.
- The serving-side preprocessing is a Pillow/numpy re-implementation of torchvision's transform. Tests check that it matches torchvision on several image shapes, and that the ONNX embeddings of catalog photos match the stored PyTorch vectors (cosine above 0.999).
- The ONNX model (about 94 MB) is not in the repository. Create it with `python ml/export_onnx.py`.

### Robustness (`python ml/eval_visual.py`)

400 catalog photos were used as queries after synthetic distortions, searching all 5,992 photos. "Same product type" is the share of the top 5 other results with the query's product type (chance is about 6%).

| Query variant | Original is top-1 | Original in top-10 | Same product type |
|---|---|---|---|
| Same photo | 100.0% | 100.0% | 68.1% |
| Crop to 60-85% | 74.5% | 92.0% | 56.2% |
| JPEG q30, half size | 65.5% | 85.5% | 57.6% |
| Brightness/contrast | 93.8% | 95.5% | 64.7% |
| Mirrored | 100.0% | 100.0% | 68.4% |
| Product on coloured background | 60.8% | 85.5% | 55.7% |
| All combined | 25.2% | 50.2% | 40.9% |

Limits: these are synthetic distortions of studio photos, not real user photos, from one random sample of 400 queries (differences of a few points between rows are within noise). The model matches overall appearance (shape, colour, texture). There is no check that an upload is clothing, and photos with busy backgrounds or people will match less well. Latency was about 25 to 65 ms per query on a laptop CPU, which is not a server figure.

## Complete the Look

Product pages show items that complete an outfit. For an item, candidates are the items most often bought in the same basket (same user, same day), restricted to complementary categories: upper body with lower body, shoes, accessories and bags; full body with shoes, accessories and bags; shoes, accessories and bags with tops, bottoms and full-body garments. Items in categories with no rule (underwear, swimwear, socks and tights, nightwear) get no row. If an item has fewer than 12 basket-backed partners, the remaining slots are filled with recently popular items from the complementary categories, and the page labels them "Popular with this kind of item" instead of "Often bought together" (83.3% of exported slots are basket-backed). This is a co-purchase count ranking, not a learned model.

Co-purchase counts are divided by sqrt(n_i * n_j) plus a shrinkage constant. On validation, Recall@8 rose with the constant (0.0551 at 0, 0.0586 at 10, 0.0624 at 100) and stopped changing from about 100 upwards, where the ranking is effectively the raw co-purchase count. The value 100 was chosen as the smallest on that plateau.

| Week | Anchors | Co-purchase Hit@8 | Co-purchase Recall@8 | Popular-in-category Hit@8 | Popular-in-category Recall@8 |
|---|---|---|---|---|---|
| Validation | 5,626 | 0.1047 | 0.0624 | 0.0754 | 0.0374 |
| Test | 5,282 | 0.0933 | 0.0585 | 0.1000 | 0.0515 |

How to read this: the co-purchase ranking clearly beat the category-popularity baseline on validation, but on the test week the Recall advantage was small (0.0585 vs 0.0515) and the baseline had the higher Hit@8. The baseline itself improved a lot between the two weeks, which suggests that the test week favoured popular items, but with correlated anchors (several per basket) and no confidence interval these numbers cannot separate that from noise. The evidence that this signal adds much beyond popularity is therefore weak. The test set was scored more than once, because the exported shrinkage constant was changed from 10 to 100 after a wider validation sweep.

## Tests

## Tests

## Complete the Look

Product pages show items that complete an outfit. For an item, candidates are the items most often bought in the same basket (same user, same day), restricted to complementary categories: upper body with lower body, shoes, accessories and bags; full body with shoes, accessories and bags; shoes, accessories and bags with tops, bottoms and full-body garments. Items in categories with no rule (underwear, swimwear, socks and tights, nightwear) get no row. If an item has fewer than 12 basket-backed partners, the remaining slots are filled with recently popular items from the complementary categories, and the page labels them "Popular with this kind of item" instead of "Often bought together" (83.3% of exported slots are basket-backed). This is a co-purchase count ranking, not a learned model.

Co-purchase counts are divided by sqrt(n_i * n_j) plus a shrinkage constant. On validation, Recall@8 rose with the constant (0.0551 at 0, 0.0586 at 10, 0.0624 at 100) and stopped changing from about 100 upwards, where the ranking is effectively the raw co-purchase count. The value 100 was chosen as the smallest on that plateau.

| Week | Anchors | Co-purchase Hit@8 | Co-purchase Recall@8 | Popular-in-category Hit@8 | Popular-in-category Recall@8 |
|---|---|---|---|---|---|
| Validation | 5,626 | 0.1047 | 0.0624 | 0.0754 | 0.0374 |
| Test | 5,282 | 0.0933 | 0.0585 | 0.1000 | 0.0515 |

How to read this: the co-purchase ranking clearly beat the category-popularity baseline on validation, but on the test week the Recall advantage was small (0.0585 vs 0.0515) and the baseline had the higher Hit@8. The baseline itself improved a lot between the two weeks, which suggests that the test week favoured popular items, but with correlated anchors (several per basket) and no confidence interval these numbers cannot separate that from noise. The evidence that this signal adds much beyond popularity is therefore weak. The test set was scored more than once, because the exported shrinkage constant was changed from 10 to 100 after a wider validation sweep.

## Tests

## Tests

- `ml/tests`: 50 pytest tests (metrics, time split, same-day leakage fix, explanations, Complete the Look, structured-search attributes, visual search, FastAPI service contract).
- `server/tests`: 55 tests (API integration and parser unit tests: auth and roles, server-side order pricing, validation and rate limits, event rules, A/B endpoints, explanations, Complete the Look, structured search, visual search).

## Run it locally

Requirements: Node 20+, Python 3.10+, MongoDB running on `127.0.0.1:27017`.

```powershell
# 1. API
cd server
npm install
# create server/.env with PORT, MONGO_URI and JWT_SECRET (see below)
npm run seed        # needs data/products.csv, see "Data" below
npm run dev

# 2. ML service
cd ml
python -m venv venv ; venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn service:app --port 8000

# 3. Client
cd client
npm install
npm run dev
```

`server/.env`:

```
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/smartstore
JWT_SECRET=use_a_long_random_string
```

The seed script creates an admin account (`admin@store.com`, password `admin123`). **Change this before any real deployment.** Without `data/products.csv` it seeds 300 random placeholder products instead.

### Data

Large files are not in the repository. To rebuild them:

1. Download `articles.csv` and `transactions_train.csv` from the Kaggle competition (accept its rules first) into `data/`.
2. `python ml/prepare_data.py` creates `data/products.csv` and `data/interactions.csv`.
3. Product photos are not included. The code expects them in `C:\smartstore-data\images` (path set in `server/src/index.js` and `ml/image_embed.py`). Without them the store shows placeholders.
4. Trained model files are in `ml/artifacts/`. To retrain: `python ml/twotower_hist.py --dim 128 --temp 0.2 --tie --seeds 3 --test --export`.

## Project structure

```
client/   React + Vite + Tailwind
server/   Express API, Mongoose models, simulator, API tests
ml/       data prep, baselines, two-tower training, image embeddings, FastAPI service, tests
```

## Known limitations

- Event endpoints are rate limited but not signed, so a determined client could still post fake clicks.
- No real traffic, so online results are simulated.
- Catalog and interactions are a 6,000-item sample of the H&M data.
- Docker files and a deployment are not included yet.

