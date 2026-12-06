-- workops-web connects to RDS with IAM DB authentication as web_app.
CREATE USER IF NOT EXISTS 'web_app'@'%' IDENTIFIED WITH AWSAuthenticationPlugin AS 'RDS';
GRANT SELECT, INSERT, UPDATE, DELETE ON workops.* TO 'web_app'@'%';
