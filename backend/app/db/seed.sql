INSERT INTO products (id, sku, name, category, unit, units_per_kg, hpp_idr, normal_price_idr, active_price_idr, min_stock_kg, base_shelf_life_days)
VALUES
    ('prod-tomat', 'VEG-TMT-01', 'Tomat Merah Segar', 'Sayur Buah', 'buah', 8, 10000, 16000, 16000, 20.0, 5),
    ('prod-bayam', 'VEG-BYM-02', 'Bayam Hijau Organik', 'Sayur Daun', 'ikat', 4, 7000, 12000, 12000, 15.0, 2),
    ('prod-wortel', 'VEG-WRT-03', 'Wortel Brastagi', 'Umbi', 'buah', 6, 9000, 15000, 15000, 18.0, 10),
    ('prod-cabai', 'VEG-CBI-04', 'Cabai Merah Keriting', 'Bumbu Segar', 'pack', 4, 28000, 42000, 42000, 12.0, 6),
    ('prod-kangkung', 'VEG-KNG-05', 'Kangkung Hidroponik', 'Sayur Daun', 'ikat', 4, 6500, 11000, 11000, 15.0, 2)
ON CONFLICT (id) DO NOTHING;

INSERT INTO inventory_batches (id, product_id, batch_code, stock_units, stock_kg, received_at, freshness_score, freshness_status)
VALUES
    ('batch-tomat-04', 'prod-tomat', 'B-TMT-04', 400, 50.0, NOW() - INTERVAL '4 days', 42, 'MULAI_LAYU'),
    ('batch-bayam-09', 'prod-bayam', 'B-BYM-09', 26, 6.5, NOW() - INTERVAL '6 hours', 91, 'SEGAR'),
    ('batch-wortel-02', 'prod-wortel', 'B-WRT-02', 228, 38.0, NOW() - INTERVAL '2 days', 86, 'SEGAR'),
    ('batch-cabai-07', 'prod-cabai', 'B-CBI-07', 88, 22.0, NOW() - INTERVAL '1 day', 88, 'SEGAR'),
    ('batch-kangkung-11', 'prod-kangkung', 'B-KNG-11', 72, 18.0, NOW() - INTERVAL '42 hours', 35, 'KRITIS')
ON CONFLICT (id) DO NOTHING;

INSERT INTO suppliers (id, name, city, distance_km, commodity_sku, unit_price_idr, daily_capacity_kg, reliability_score, telegram_handle)
VALUES
    ('sup-lembang', 'Gapoktan Lembang Lestari', 'Bandung Barat', 58.0, 'VEG-BYM-02', 6800, 120.0, 0.94, '@gapoktan_lembang_demo'),
    ('sup-puncak', 'Tani Cisarua Sejahtera', 'Bogor Puncak', 24.5, 'VEG-BYM-02', 7100, 80.0, 0.97, '@tani_cisarua_demo'),
    ('sup-cianjur', 'Koperasi Hijau Cipanas', 'Cianjur', 41.0, 'VEG-BYM-02', 6950, 150.0, 0.90, '@koperasi_cipanas_demo'),
    ('sup-dramaga', 'Sentra Sayur Dramaga', 'Bogor', 12.0, 'VEG-TMT-01', 9800, 200.0, 0.95, '@sentra_dramaga_demo')
ON CONFLICT (id) DO NOTHING;

INSERT INTO iot_telemetry (zone_name, temperature_c, humidity_pct, source)
VALUES
    ('Rak Penyimpanan Utama', 26.5, 78.0, 'seed');
