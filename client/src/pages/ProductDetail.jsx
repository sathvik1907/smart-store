import RecRow from "../components/RecRow";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { useCart, getSizesForProduct, defaultSizeForProduct } from "../context/CartContext";
import { useCurrency } from "../context/CurrencyContext";
import { track } from "../tracking";
import { PLACEHOLDER } from "../placeholder";

function Stars({ value, size = "text-sm" }) {
  const filled = Math.round(Number(value) || 0);
  return (
    <span className={`${size} tracking-tight text-accent`} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (n <= filled ? "\u2605" : "\u2606")).join("")}
    </span>
  );
}

function getFaqs(product) {
  const cat = product?.category || "apparel";
  return [
    {
      q: "How does this item fit?",
      a: `This ${cat.toLowerCase()} piece is cut to a standard modern fit. If you prefer a more relaxed drape or are between sizes, we recommend sizing up.`,
    },
    {
      q: "What are the shipping times and costs?",
      a: "Standard shipping is complimentary on all orders. Orders are typically dispatched within 1-2 business days and delivered within 3-5 business days.",
    },
    {
      q: "What is your return and exchange policy?",
      a: "Unworn items with original tags attached can be returned or exchanged within 30 days of delivery. You can track your order status anytime from your Orders page.",
    },
    {
      q: "How should I care for this garment?",
      a: "Machine wash cold on a gentle cycle with similar colours, reshape while damp, and line dry to preserve fabric texture and fit. Always check the interior care label for item-specific instructions.",
    },
    {
      q: "Can I view prices in my local currency?",
      a: "Yes. Use the currency selector in the navigation bar at any time to switch between INR, USD, EUR, GBP, and JPY.",
    },
  ];
}

export default function ProductDetail() {
  const { id } = useParams();
  const { user, token } = useAuth();
  const { add } = useCart();
  const { formatPrice } = useCurrency();
  const [p, setP] = useState(null);
  const [size, setSize] = useState("M");
  const [reviews, setReviews] = useState([]);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reviewMsg, setReviewMsg] = useState("");
  const [reviewErr, setReviewErr] = useState("");
  const [openFaq, setOpenFaq] = useState(0);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(false);

  useEffect(() => {
    setP(null);
    setReviews([]);
    setRating(0);
    setHoverRating(0);
    setComment("");
    setOpenFaq(0);
    setError("");
    setReviewMsg("");
    setReviewErr("");
    api(`/products/${id}`)
      .then((prod) => {
        setP(prod);
        setSize(defaultSizeForProduct(prod));
      })
      .catch((e) => setError(e.message));
    api(`/products/${id}/reviews`).then(setReviews).catch(() => setReviews([]));
  }, [id]);

  // Pre-fill form only if the signed-in user already reviewed this product
  useEffect(() => {
    if (!user) return;
    const mine = reviews.find((r) => String(r.user) === String(user.id || user._id));
    if (mine) {
      setRating(mine.rating);
      setComment(mine.comment || "");
    }
  }, [reviews, user]);

  const lastTracked = useRef(null);
  useEffect(() => {
    if (lastTracked.current === id) return;
    lastTracked.current = id;
    track("view", id, { source: "detail" });
  }, [id]);

  function handleAdd() {
    add(p, 1, size);
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  }

  async function submitReview(e) {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setReviewErr("Please select a star rating (1 to 5) before submitting.");
      return;
    }
    setSubmitting(true);
    setReviewErr("");
    setReviewMsg("");
    try {
      const res = await api(`/products/${id}/reviews`, {
        method: "POST",
        token,
        body: { rating, comment },
      });
      setP((prev) => (prev ? { ...prev, avgRating: res.avgRating, reviewCount: res.reviewCount } : prev));
      setReviews((prev) => [res.review, ...prev.filter((r) => r._id !== res.review._id)]);
      setReviewMsg("Your review has been saved.");
    } catch (err) {
      setReviewErr(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (error) return <p className="text-red-700 text-sm py-8">{error}</p>;
  if (!p) return <p className="text-muted text-sm py-8">Loading...</p>;

  const activeStars = hoverRating || rating;
  const sizes = getSizesForProduct(p);
  const faqs = getFaqs(p);

  return (
    <div className="py-2">
      <div className="mb-6">
        <Link
          to="/"
          className="text-xs uppercase tracking-[0.14em] text-muted border-b border-transparent hover:text-ink hover:border-ink pb-0.5 transition-colors"
        >
          Back to collection
        </Link>
      </div>

      <div className="grid md:grid-cols-2 gap-10 lg:gap-14 items-start pb-14 border-b border-rule">
        <div className="bg-sand border border-rule/70 overflow-hidden">
          <img
            src={p.imageUrl}
            alt={p.title}
            onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = PLACEHOLDER; }}
            className="w-full aspect-[4/5] object-cover"
          />
        </div>

        <div className="md:py-4 space-y-6">
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.16em] text-accent">{p.category}</p>
            <h1 className="font-serif text-3xl md:text-4xl leading-tight text-ink">{p.title}</h1>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <p className="text-xl text-ink">{formatPrice(p.price)}</p>
              {p.reviewCount > 0 && (
                <a href="#reviews" className="flex items-center gap-1.5 text-xs text-muted hover:text-ink">
                  <Stars value={p.avgRating} />
                  <span>{Number(p.avgRating).toFixed(1)} ({p.reviewCount} {p.reviewCount === 1 ? "review" : "reviews"})</span>
                </a>
              )}
            </div>
          </div>

          {p.description && (
            <div className="border-t border-rule pt-6">
              <p className="text-xs uppercase tracking-[0.14em] text-muted mb-2">Details</p>
              <p className="text-sm text-muted leading-relaxed">{p.description}</p>
            </div>
          )}

          {/* Size Selector */}
          <div className="border-t border-rule pt-6 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-[0.14em] text-muted">Size</p>
              <span className="text-xs text-ink font-medium">{size}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {sizes.map((s) => {
                const selected = size === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSize(s)}
                    aria-pressed={selected}
                    className={
                      "min-w-12 px-3.5 py-2 text-xs uppercase tracking-[0.12em] border transition-colors " +
                      (selected
                        ? "border-ink bg-ink text-paper"
                        : "border-rule bg-paper text-ink hover:border-ink")
                    }
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-4">
            <button
              onClick={handleAdd}
              className="w-full sm:w-auto min-w-52 bg-ink text-paper text-xs uppercase tracking-[0.14em] px-8 py-3.5 hover:bg-accent transition-colors"
            >
              {added ? `Added (${size})` : `Add to cart - ${size}`}
            </button>
          </div>

          {/* Product FAQs Accordion */}
          <div className="border-t border-rule pt-6">
            <p className="text-xs uppercase tracking-[0.16em] text-accent mb-3">Frequently asked questions</p>
            <div className="divide-y divide-rule border-t border-b border-rule">
              {faqs.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-3.5 flex items-center justify-between gap-4 text-left text-sm font-medium text-ink hover:text-accent transition-colors"
                    >
                      <span>{item.q}</span>
                      <span className="text-muted text-base leading-none shrink-0">{isOpen ? "-" : "+"}</span>
                    </button>
                    {isOpen && (
                      <p className="pb-4 text-sm text-muted leading-relaxed">{item.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Customer Reviews Section */}
      <section id="reviews" className="py-14 border-b border-rule space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-accent mb-1">Customer feedback</p>
            <h2 className="font-serif text-2xl text-ink">Reviews &amp; ratings</h2>
          </div>
          <div className="flex items-center gap-2 text-sm">
            {p.reviewCount > 0 ? (
              <>
                <Stars value={p.avgRating} size="text-base" />
                <span className="font-medium text-ink">{Number(p.avgRating).toFixed(1)}</span>
                <span className="text-muted">({p.reviewCount} {p.reviewCount === 1 ? "review" : "reviews"})</span>
              </>
            ) : (
              <span className="text-xs uppercase tracking-[0.14em] text-muted">No reviews yet</span>
            )}
          </div>
        </div>

        <div className="grid lg:grid-cols-[360px_1fr] gap-10 items-start">
          <div className="border border-rule bg-paper p-6 space-y-5">
            <h3 className="font-serif text-xl text-ink">Write a review</h3>
            {user ? (
              <form onSubmit={submitReview} className="space-y-5">
                <div>
                  <p className="text-xs uppercase tracking-[0.14em] text-muted mb-2">Your rating</p>
                  <div
                    className="flex items-center gap-1"
                    onMouseLeave={() => setHoverRating(0)}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => { setRating(n); setReviewErr(""); }}
                        onMouseEnter={() => setHoverRating(n)}
                        aria-label={`Rate ${n} out of 5`}
                        className={`text-2xl leading-none px-0.5 transition-transform hover:scale-110 ${
                          n <= activeStars ? "text-accent" : "text-rule"
                        }`}
                      >
                        {"\u2605"}
                      </button>
                    ))}
                    <span className="ml-2 text-xs text-muted">
                      {rating > 0 ? `${rating} / 5` : "Select a rating"}
                    </span>
                  </div>
                </div>

                <div>
                  <label htmlFor="rev-comment" className="block text-xs uppercase tracking-[0.14em] text-muted mb-1.5">
                    Comment
                  </label>
                  <textarea
                    id="rev-comment"
                    rows="3"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share your thoughts on fit, fabric, or quality..."
                    className="w-full bg-transparent border border-rule p-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-ink outline-none resize-y"
                  />
                </div>

                <button
                  disabled={submitting}
                  className="w-full bg-ink text-paper text-xs uppercase tracking-[0.14em] py-3 hover:bg-accent transition-colors disabled:opacity-50"
                >
                  {submitting ? "Saving..." : "Submit review"}
                </button>
                {reviewMsg && <p className="text-xs text-accent">{reviewMsg}</p>}
                {reviewErr && <p className="text-xs text-red-700">{reviewErr}</p>}
              </form>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-muted">Log in to rate this item and share feedback with other shoppers.</p>
                <Link
                  to="/login"
                  state={{ from: `/product/${id}` }}
                  className="inline-block bg-ink text-paper text-xs uppercase tracking-[0.14em] px-5 py-2.5 hover:bg-accent transition-colors"
                >
                  Log in to review
                </Link>
              </div>
            )}
          </div>

          <div className="space-y-4">
            {reviews.length === 0 ? (
              <p className="text-sm text-muted py-4">Be the first to review this piece.</p>
            ) : (
              <div className="divide-y divide-rule border-t border-b border-rule">
                {reviews.map((r) => (
                  <article key={r._id} className="py-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-medium text-ink">{r.userName}</span>
                        {r.verifiedPurchase && (
                          <span className="text-[11px] uppercase tracking-[0.12em] bg-sand border border-rule px-2 py-0.5 text-accent">
                            Verified purchase
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-muted">{new Date(r.createdAt).toLocaleDateString()}</span>
                    </div>
                    <Stars value={r.rating} />
                    {r.comment && <p className="text-sm text-muted leading-relaxed">{r.comment}</p>}
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mt-14"><RecRow title="More like this" path={`/products/${id}/similar`} /></div>
      <div className="mt-12"><RecRow title="Complete the look" path={`/products/${id}/look`} /></div>
    </div>
  );
}
