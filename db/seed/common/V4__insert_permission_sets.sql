-- Permission sets are shared by local and AWS dev profiles.
INSERT INTO permission_sets (id, code, name, description, is_deleted, created_by, updated_by) VALUES
    (1, 'PLATFORM_ADMIN', 'WorkOps管理者', 'WorkOps全体を管理する運営側利用者', FALSE, NULL, NULL),
    (2, 'TENANT_MANAGER', 'テナント管理者', '部署とユーザーを管理するテナント利用者', FALSE, NULL, NULL),
    (3, 'REQUEST_VIEWER', '申請閲覧者', '申請を参照するテナント利用者', FALSE, NULL, NULL),
    (4, 'REQUEST_EDITOR', '申請編集者', '申請の作成・提出を行うテナント利用者', FALSE, NULL, NULL),
    (5, 'REQUEST_MANAGER', '申請管理者', '申請の承認と申請種別の管理を行うテナント利用者', FALSE, NULL, NULL),
    (6, 'ASSET_VIEWER', '資産閲覧者', '資産を参照するテナント利用者', FALSE, NULL, NULL),
    (7, 'ASSET_EDITOR', '資産編集者', '資産の登録・更新を行うテナント利用者', FALSE, NULL, NULL),
    (8, 'ASSET_MANAGER', '資産管理者', '資産の削除と資産分類の管理を行うテナント利用者', FALSE, NULL, NULL);
