-- 購買との連携に使う列と表。持ち主は request（購買状況・送信待ち）と asset（資産登録待ち）。
ALTER TABLE request_types
    ADD COLUMN is_purchase_required BOOLEAN NOT NULL DEFAULT FALSE AFTER sort_order;

CREATE TABLE request_purchase_statuses (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by BIGINT NULL,
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    updated_by BIGINT NULL,
    UNIQUE KEY uq_request_purchase_statuses_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE requests
    ADD COLUMN purchase_status_code VARCHAR(50) NULL AFTER status_code,
    ADD COLUMN approved_at DATETIME(6) NULL AFTER submitted_at;

CREATE TABLE request_purchase_outbox (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    company_id BIGINT NOT NULL,
    request_id BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    sent_at DATETIME(6) NULL,
    KEY ix_request_purchase_outbox_sent_at (sent_at, id),
    CONSTRAINT fk_request_purchase_outbox_company FOREIGN KEY (company_id) REFERENCES companies (id),
    CONSTRAINT fk_request_purchase_outbox_request FOREIGN KEY (request_id) REFERENCES requests (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE asset_intakes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    company_id BIGINT NOT NULL,
    item_name VARCHAR(100) NOT NULL,
    quantity INT NOT NULL,
    request_id BIGINT NOT NULL,
    purchase_order_id BIGINT NOT NULL,
    receipt_id BIGINT NOT NULL,
    status_code VARCHAR(50) NOT NULL,
    asset_id BIGINT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by BIGINT NULL,
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    updated_by BIGINT NULL,
    UNIQUE KEY uq_asset_intakes_company_receipt (company_id, receipt_id),
    CONSTRAINT fk_asset_intakes_company FOREIGN KEY (company_id) REFERENCES companies (id),
    CONSTRAINT fk_asset_intakes_asset FOREIGN KEY (asset_id) REFERENCES assets (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
