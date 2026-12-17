import pandas as pd
import torch

from twotower_hist import HistTower, build_hist


def test_user_vec_only_uses_items_before_target_day():
    # stored ids are item+1; items 2,3,4,5 bought on days 1,2,3,3
    H = torch.tensor([[3, 4, 5, 6]])
    D = torch.tensor([[1, 2, 3, 3]])
    model = HistTower(n_items=10, dim=8, H=H, D=D)
    u = torch.tensor([0])

    _, cnt_all = model.user_vec(u)
    assert cnt_all.item() == 4  # evaluation uses the full history

    _, cnt_before = model.user_vec(u, before=torch.tensor([3]))
    assert cnt_before.item() == 2  # same-day items are hidden in training

    _, cnt_excl = model.user_vec(u, exclude=torch.tensor([3]), before=torch.tensor([3]))
    assert cnt_excl.item() == 1  # and the target item itself too


def test_build_hist_keeps_most_recent_items_and_pads():
    df = pd.DataFrame({
        "user": [0, 0, 0, 1],
        "i": [10, 11, 12, 5],
        "date": pd.to_datetime(["2020-07-01", "2020-07-02", "2020-07-03", "2020-07-01"]),
    })
    H, D = build_hist(df, n_users=2, L=2)
    assert H[0].tolist() == [12, 13]  # items 11 and 12 (+1), oldest first
    assert H[1].tolist() == [0, 6]    # padding, then item 5 (+1)
    assert D[1, 0].item() == 0
