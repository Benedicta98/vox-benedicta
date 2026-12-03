# Repertoire Tracker 5.0 strings — cinematic experience. key: (english, hungarian)
S3 = {
# Graphics profiles (CALM is stored as before but presented as Eco)
"vq_calm": ("Eco", "Eco"),
"vq_calm_sub": ("Minimal energy: a still world without continuous motion, 60 Hz.", "Minimális energia: nyugodt világ folyamatos mozgás nélkül, 60 Hz."),
"vq_balanced_sub": ("Gentle motion and fewer particles at 30 fps ambience — easy on the battery.", "Finom mozgás, kevesebb részecske, 30 fps-es háttér — kíméli az akkumulátort."),
"vq_high": ("High", "Magas"),
"vq_high_sub": ("Detailed living worlds at 60 fps: light, particles and shimmer.", "Részletgazdag, élő világok 60 fps-sel: fény, részecskék, csillogás."),
"vq_ultra": ("Ultra", "Ultra"),
"vq_ultra_sub": ("Every living element, depth of field and up to 120 Hz.", "Minden élő elem, mélységélesség és akár 120 Hz."),
"vq_cinematic": ("Cinematic", "Filmszerű"),
"vq_cinematic_sub": ("The full atmosphere: camera moves, the most particles, up to 120 Hz.", "A teljes atmoszféra: kameramozgás, a legtöbb részecske, akár 120 Hz."),
"vq_battery_note": ("Battery saver is on, so the effects are reduced to Eco.", "Az energiatakarékos mód be van kapcsolva, ezért az effektek Eco szintre csökkentek."),
"setting_reduced_motion": ("Reduced motion", "Csökkentett mozgás"),
"setting_reduced_motion_sub": ("Nothing moves on its own; celebrations appear with a soft fade, never flashing.", "Semmi sem mozog magától; az ünneplések lágy áttűnéssel jelennek meg, villogás nélkül."),
"setting_light_effects": ("Light effects", "Fényhatások"),
"setting_light_effects_sub": ("Halos, light rays, glints and the slow change of light.", "Fényudvarok, fénysugarak, csillanások és a fény lassú változása."),
"setting_gyro": ("Card tilt with the phone", "Kártyadöntés a telefonnal"),
"setting_gyro_sub": ("Collectible cards follow the gyroscope (uses a little battery).", "A gyűjthető kártyák követik a giroszkópot (kevés akkumulátort használ)."),
# Sound & haptics
"settings_sound": ("Sound & haptics", "Hang és haptika"),
"setting_sounds": ("Sounds", "Hangok"),
"setting_sounds_sub": ("The app's own synthesized sounds — off by default.", "Az app saját, szintetizált hangjai — alapból kikapcsolva."),
"setting_sound_effects": ("Interface sounds", "Kezelőfelület-hangok"),
"setting_sound_effects_sub": ("A crystal for a bar, a glissando for a bridge.", "Kristályhang egy ütemhez, glisszandó egy hídhoz."),
"setting_fanfares": ("Fanfares", "Fanfárok"),
"setting_fanfares_sub": ("Level-ups, new worlds and finished pieces.", "Szintlépés, új világ, befejezett zenemű."),
"setting_ambient": ("World ambience", "Világok hangkörnyezete"),
"setting_ambient_sub": ("A quiet ambience for each world. Never during practice.", "Halk, világonként egyedi hangkörnyezet. Gyakorlás közben soha."),
"setting_volume": ("Volume", "Hangerő"),
"sound_practice_note": ("No background music or sound plays while you practise; every sound answers your own tap.", "Gyakorlás közben nem szól háttérzene vagy hang; minden hang a saját koppintásodra felel."),
# Performance
"settings_performance": ("Performance", "Teljesítmény"),
"setting_perf_overlay": ("Live performance meter", "Élő teljesítménymérő"),
"setting_perf_overlay_sub": ("Frame rate, frame time, missed frames and memory over the app.", "Képkockasebesség, képkocka-idő, kihagyott képkockák és memória az app fölött."),
"perf_display": ("Display: %1$s Hz now · up to %2$s Hz", "Kijelző: most %1$s Hz · legfeljebb %2$s Hz"),
"perf_measure": ("Measure for 15 seconds", "Mérés 15 másodpercig"),
"perf_measuring": ("Measuring… use the app as usual (%1$d s)", "Mérés… használd az appot a szokásos módon (%1$d mp)"),
"perf_measure_hint": ("Scroll, open the universe or a card: only frames that are really drawn are counted.", "Görgess, nyisd meg az univerzumot vagy egy kártyát: csak a ténylegesen kirajzolt képkockák számítanak."),
"perf_fps": ("Frame rate", "Képkockasebesség"),
"perf_frame_time": ("Frame time (median · 95% · 99%)", "Képkocka-idő (medián · 95% · 99%)"),
"perf_jank": ("Missed frames", "Kihagyott képkockák"),
"perf_memory": ("Memory (Java · native)", "Memória (Java · natív)"),
"perf_frames": ("Frames measured", "Mért képkockák"),
"perf_verdict_smooth": ("Smooth", "Gördülékeny"),
"perf_verdict_mostly": ("Mostly smooth", "Többnyire gördülékeny"),
"perf_verdict_stutter": ("Stutters — a lighter profile will help", "Akadozik — egy könnyebb profil segít"),
"perf_verdict_few": ("Too few frames drawn — use the app while measuring", "Túl kevés képkocka — mérés közben használd az appot"),
"perf_last": ("Last measurement · %1$s · %2$s", "Utolsó mérés · %1$s · %2$s"),
"perf_unsupported": ("Frame metrics are not available on this device.", "Ezen a készüléken nem érhetők el képkocka-adatok."),
}

# 5.0 cycle 3: ascension tiers, card evolution, world unlock cinematic
S3.update({
"ascend_rank": ("A new rank", "Új rang"),
"ascend_legendary": ("Legendary rank", "Legendás rang"),
"ascend_from_rank": ("from %1$s", "eddig: %1$s"),
"world_unlock_eyebrow": ("A new world opens", "Új világ nyílt meg"),
"world_unlock_by_level": ("Earned by reaching level %1$d", "A %1$d. szint elérésével nyílt meg"),
"world_unlock_by_achievement": ("Earned with: %1$s", "Kiérdemelted: %1$s"),
"world_unlock_enter": ("Enter the world", "Belépés a világba"),
"world_unlock_later": ("Later", "Később"),
"world_unlock_skip": ("Skip", "Kihagyás"),
"card_evolved_text": ("%1$s → %2$s", "%1$s → %2$s"),
})

# 5.0 cycle 4: the finale of a completed piece, staged in its era's style
S3.update({
"finale_eyebrow": ("Piece completed", "Darab befejezve"),
"finale_style_baroque": ("Baroque finale · voices entering in fugue", "Barokk finálé · fúgában belépő szólamok"),
"finale_style_classical": ("Classical finale · in perfect balance", "Klasszikus finálé · tökéletes egyensúlyban"),
"finale_style_romantic": ("Romantic finale · a moonlit swell", "Romantikus finálé · holdfényes hullám"),
"finale_style_modern": ("Modern finale · chance and crystal", "Modern finálé · véletlen és kristály"),
"finale_style_film": ("Cinematic finale · lights, camera, music", "Filmzenei finálé · fény, kamera, zene"),
"finale_bars": ("%1$d/%1$d bars learned", "%1$d/%1$d ütem megtanulva"),
"finale_completed_on": ("Completed on %1$s", "Befejezve: %1$s"),
"finale_gallery_place": ("No. %1$d in your gallery", "%1$d. mű a galériádban"),
"finale_a11y": ("Piece completed: %1$s, %2$s", "Darab befejezve: %1$s, %2$s"),
})

# 5.0.1: the record of an unexpected stop, to copy or share with the developer
S3.update({
"crash_title": ("The app closed unexpectedly last time", "Az alkalmazás legutóbb váratlanul bezárult"),
"crash_body": ("Below is the technical description of the error. It holds no repertoire or personal data. Copy or share it with the developer so the fault can be fixed.", "Lent a hiba műszaki leírása látható. Nincs benne repertoár- vagy személyes adat. Másold ki vagy oszd meg a fejlesztővel, hogy a hibát javítani lehessen."),
"crash_copy": ("Copy", "Másolás"),
"crash_copied": ("Copied", "Kimásolva"),
"crash_share": ("Share", "Megosztás"),
"crash_close": ("Close", "Bezárás"),
})
