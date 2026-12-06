-- Business masters are authentication-independent seed data owned by the request and asset modules.
INSERT INTO request_statuses (id, code, name, sort_order, is_deleted, created_by, updated_by) VALUES
    (1, 'DRAFT', '下書き', 10, FALSE, NULL, NULL),
    (2, 'SUBMITTED', '提出済み', 20, FALSE, NULL, NULL),
    (3, 'APPROVED', '承認済み', 30, FALSE, NULL, NULL),
    (4, 'REJECTED', '却下', 40, FALSE, NULL, NULL),
    (5, 'WITHDRAWN', '取下げ', 50, FALSE, NULL, NULL);

INSERT INTO asset_statuses (id, code, name, sort_order, is_deleted, created_by, updated_by) VALUES
    (1, 'AVAILABLE', '利用可能', 10, FALSE, NULL, NULL),
    (2, 'LENT', '貸出中', 20, FALSE, NULL, NULL),
    (3, 'REPAIRING', '修理中', 30, FALSE, NULL, NULL),
    (4, 'DISPOSED', '廃棄済み', 40, FALSE, NULL, NULL);

INSERT INTO asset_categories (id, company_id, code, name, sort_order, is_deleted, created_by, updated_by) VALUES
    (1, 1, 'NOTE_PC', 'ノートPC', 10, FALSE, NULL, NULL),
    (2, 1, 'DESKTOP_PC', 'デスクトップPC', 20, FALSE, NULL, NULL),
    (3, 1, 'MONITOR', 'モニター', 30, FALSE, NULL, NULL),
    (4, 1, 'TABLET', 'タブレット', 40, FALSE, NULL, NULL),
    (5, 1, 'NETWORK_DEVICE', 'ネットワーク機器', 50, FALSE, NULL, NULL),
    (6, 1, 'OTHER', 'その他', 60, FALSE, NULL, NULL),
    (7, 2, 'PC', 'PC', 10, FALSE, NULL, NULL),
    (8, 2, 'MOBILE', 'モバイル端末', 20, FALSE, NULL, NULL),
    (9, 2, 'OTHER', 'その他', 30, FALSE, NULL, NULL);

INSERT INTO request_types (id, company_id, code, name, sort_order, is_deleted, created_by, updated_by) VALUES
    (1, 1, 'EQUIPMENT_PURCHASE', '備品購入申請', 10, FALSE, NULL, NULL),
    (2, 1, 'REPAIR_REQUEST', '修理依頼申請', 20, FALSE, NULL, NULL),
    (3, 1, 'DISPOSAL_REQUEST', '廃棄申請', 30, FALSE, NULL, NULL),
    (4, 2, 'PC_REQUEST', 'PC申請', 10, FALSE, NULL, NULL),
    (5, 2, 'MOBILE_REQUEST', 'モバイル端末申請', 20, FALSE, NULL, NULL),
    (6, 2, 'OTHER_REQUEST', 'その他申請', 30, FALSE, NULL, NULL);
