-- Unknown-country configs must never be published by default.
UPDATE countries SET enabled = 0 WHERE code = 'ZZ';
