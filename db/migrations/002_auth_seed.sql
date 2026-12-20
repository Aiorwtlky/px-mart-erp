INSERT IGNORE INTO auth_state(section,content) VALUES
('users',JSON_ARRAY()),('roles',JSON_ARRAY()),('sessions',JSON_OBJECT()),('logs',JSON_ARRAY()),('attempts',JSON_OBJECT());
