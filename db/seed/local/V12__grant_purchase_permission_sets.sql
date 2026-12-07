-- 編集者に購買担当、管理者に購買管理者を付ける。
INSERT INTO user_permission_sets (user_id, permission_set_id) VALUES
    (2, 9),
    (3, 10),
    (5, 9),
    (6, 10);
