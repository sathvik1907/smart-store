from pathlib import Path
p = Path("twotower_hist.py")
s = p.read_text().replace("\r", "")

def sub(old, new):
    global s
    assert s.count(old) == 1, "NOT FOUND: " + old
    s = s.replace(old, new)

sub('    def __init__(self, n_items, dim, H, D):\n        super().__init__()\n        self.n_items = n_items\n',
    '    def __init__(self, n_items, dim, H, D, tie=False):\n        super().__init__()\n        self.n_items = n_items\n        self.tie = tie\n')
sub('        e = self.hist_emb(h) * mask.unsqueeze(-1)',
    '        base = self.item_emb(h.clamp(min=1) - 1) if self.tie else self.hist_emb(h)\n        e = base * mask.unsqueeze(-1)')
sub('model.user_vec(ub, exclude=ib, before=tb)',
    'model.user_vec(ub, exclude=None if args.keep_repeats else ib, before=tb)')
sub('    model = HistTower(n_items, args.dim, H, D)',
    '    model = HistTower(n_items, args.dim, H, D, tie=args.tie)')
sub('    p.add_argument("--verbose", action="store_true")',
    '    p.add_argument("--verbose", action="store_true")\n'
    '    p.add_argument("--keep-repeats", action="store_true", help="do not hide earlier purchases of the target item")\n'
    '    p.add_argument("--tie", action="store_true", help="share one embedding table for history and targets")')
sub('        hv = model.hist_emb.weight.numpy().astype("float32")  # row 0 = padding',
    '        hv = (np.vstack([np.zeros((1, iv.shape[1]), "float32"), model.item_emb.weight.numpy()])\n'
    '              if model.tie else model.hist_emb.weight.numpy()).astype("float32")  # row 0 = padding')

p.write_text(s)
print("patched OK")
