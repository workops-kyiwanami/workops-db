-- 手元で WorkOps だけを動かしたときに、購買と行き来する画面（申請の購買状況・資産登録待ち）を見られるようにする例。
-- 購買の手元用の初期データ（workops-purchase/api/db/seeds.rb）と申請の番号をそろえる：申請 3 は手配待ち、申請 5 は手配中。

UPDATE requests
SET status_code = 'APPROVED', purchase_status_code = 'AWAITING_ARRANGEMENT', updated_by = 3, updated_at = '2026-05-02 15:00:00.000000'
WHERE id = 3;

UPDATE requests
SET purchase_status_code = 'ORDERED'
WHERE id = 5;

-- 購買で検収が済んだ申請、残りを取り消した申請。
INSERT INTO requests (
    company_id, requester_user_id, asset_id, request_type_id, status_code, purchase_status_code,
    title, content, review_comment, submitted_at, created_by, updated_by, created_at, updated_at
) VALUES
    (1, 2, NULL, 1, 'APPROVED', 'DELIVERED', '経理部ノートPC購入申請', '経理部の入れ替え用ノートPCの購入を申請します。', NULL,
     '2026-05-08 09:00:00.000000', 2, 3, '2026-05-08 08:30:00.000000', '2026-05-12 10:00:00.000000'),
    (1, 2, NULL, 1, 'APPROVED', 'CANCELLED', '開発部モニター購入申請', '開発部の増設用モニターの購入を申請します。', NULL,
     '2026-05-09 09:00:00.000000', 2, 3, '2026-05-09 08:30:00.000000', '2026-05-13 10:00:00.000000');

-- 申請 5 の発注 1 で届いた1台。購買で検収済みで、資産への登録を待っている。
INSERT INTO asset_intakes (company_id, item_name, quantity, request_id, purchase_order_id, receipt_id, status_code, created_at, updated_at)
VALUES (1, 'デスクトップPC', 1, 5, 1, 1, 'PENDING', '2026-05-11 10:00:00.000000', '2026-05-11 10:00:00.000000');
