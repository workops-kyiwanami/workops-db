-- 購買の権限セットと購買状況。購買手配ありの申請種別は既存の購入申請に付ける。
INSERT INTO permission_sets (id, code, name, description, is_deleted, created_by, updated_by) VALUES
    (9, 'PURCHASE_STAFF', '購買担当', '発注・入荷・検収を行うテナント利用者', FALSE, NULL, NULL),
    (10, 'PURCHASE_MANAGER', '購買管理者', '発注の取消・入荷の逆記録・仕入先の管理も行うテナント利用者', FALSE, NULL, NULL);

INSERT INTO request_purchase_statuses (id, code, name, sort_order, is_deleted, created_by, updated_by) VALUES
    (1, 'AWAITING_ARRANGEMENT', '手配待ち', 10, FALSE, NULL, NULL),
    (2, 'ORDERED', '手配中', 20, FALSE, NULL, NULL),
    (3, 'DELIVERED', '納品済', 30, FALSE, NULL, NULL),
    (4, 'CANCELLED', '手配中止', 40, FALSE, NULL, NULL);

UPDATE request_types SET is_purchase_required = TRUE WHERE code IN ('EQUIPMENT_PURCHASE', 'PC_REQUEST');
