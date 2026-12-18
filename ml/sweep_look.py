import sys

from build_look import evaluate_look, fit_look, load_categories, show
from look_rules import allowed_table
from split import load_data

train, val, test, items = load_data()
cat, names = load_categories(items)
allowed = allowed_table(names)
for s in [float(x) for x in sys.argv[1:]]:
    show(f"VALIDATION shrink={s:g}", evaluate_look(fit_look(train, len(items), cat, allowed, s), val, cat, allowed))
