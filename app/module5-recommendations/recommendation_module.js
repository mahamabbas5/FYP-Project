/*!
 * FitCheck · Module 5 — Fashion Recommendation & Personalization   v1.0.0
 * SRS: FE-5.1 – FE-5.9, mockups M5 (style search), M7 (skin tone), M9 (mood), plus the "For You" feed (M3) and Style DNA (M14).
 * Self-contained: no dependencies, no global CSS, nothing outside its container.
 *
 * WHAT THIS MODULE OWNS: its own screens — For You, Search, Brands, Mood, Skin Tone, Style DNA, Budget, Tailors, Saved. It does NOT include an app
 * header, bottom navigation, floating AI button, profile/privacy screens, or any other module's screens.
 *
 * INTEGRATION (host app / Module 1 shell):
 *   const rec = FitCheckModule5.mount(containerElement, {
 *     userId:           'uid-from-module-1',
 *     isGuest:          false,                       // guests can browse; saving / face photo / voice call requireAccount()
 *     language:         'en' | 'ur',   onLanguageChange(lang) {},
 *     screens:          ['foryou','search','brands','mood','skin','dna','budget','tailors','saved'],   // which screens to show (default all);
 *                                                    // with ONE entry the internal tab bar is hidden so the host can use its own
 *                                                    // navigation, e.g. mount({screens:['foryou']}) inside Home, ['search'] in Style
 *     screen:           'search',                    // which one opens first
 *     initialProfile:   { tone, recommended, avoid, persona, personaTags, ... },   // saved Style DNA from the backend (optional)
 *     initialWishlist:  [catalogId, ...],
 *     onProfileChange(profile) {},                   // fires after a skin-tone result / persona / preference change — Module 1 / M14 stores it
 *     onWishlistChange(ids) {},
 *     onNavigate(target, payload) {},                // 'virtual_tryon' {catalogId, garment}  |  'home'
 *     requireAccount(reason) {},                     // host opens its sign-up flow (Module 1)
 *     consent: { has(scope), request(scope, textObj) },   // scope: 'face' | 'voice' — omit to use the built-in bilingual sheet
 *     getVendors() -> Promise<vendor[]>              // FitCheck PARTNER tailors (admin-onboarded): {id,name,type,address,lat,lng,phone,website,hours,photo,trust,specializations[]}
 *     getBrands()  -> Promise<brand[]>               // brand registry with admin status: {name,site,description,status:'partner'|'listed',products}
 *     vendorProvider: { nearby({lat,lng,radiusKm}), geocode(q) }   // optional: plug the FitCheck backend (/api/recommendations/vendors/nearby|geocode)
 *                                                    // for Google ratings/photos; default = built-in OpenStreetMap provider (free, no key)
 *     location: {lat,lng}, city: 'Islamabad'|'Rawalpindi'|'Lahore'|'Karachi'|'Faisalabad'   // start point; tailors are searchable anywhere in Pakistan
 *   });
 *   rec.setLanguage('ur'); rec.setGuest(false); rec.goto('mood'); rec.withdrawConsent('face'); rec.destroy();
 *
 * PRODUCTION WIRING: the browser copy of the ranking logic lets the module be built and tested alone. In the integrated app the
 * same results come from recommendation_router.py (/api/recommendations/search, /feed, /skin-tone, /mood, /style-dna, /budget,
 * /vendors-for, /wishlist). Swap the local search()/curate()/budgetPlan()/analyzeSkin() calls for those endpoints.
 */
(function (global) {
'use strict';
const M5_DATA = {"CATALOG": [{"id": 1, "name": "Embroidered Broshia 3 Piece (A22-26-107FH-VG)", "brand": "Khaadi", "category": "shalwar kameez", "colors": ["multi"], "occasion": ["eid", "party"], "mood": ["elegant", "happy"], "season": ["fall", "winter"], "fabric": "broshia", "price": 6800, "tags": ["unstitched", "embroidered", "3-piece"], "style": "eastern", "image": "https://pk.khaadi.com/on/demandware.static/-/Sites-khaadi-master-catalog/default/dw228026ab/images/hi-res/a22-26-107fh_multi_1.jpg", "url": "https://pk.khaadi.com/fabrics-3-piece/A22-26-107FH-VG_MULTI.html", "source": "https://www.trendcompare.pk/products/khaadi-a22-26-107fh-vg-multi-html", "stock": "out"}, {"id": 2, "name": "Embroidered Lawn 3 Piece (A22-26-118FF2-VG)", "brand": "Khaadi", "category": "shalwar kameez", "colors": ["multi"], "occasion": ["eid", "party", "casual"], "mood": ["happy", "elegant"], "season": ["spring", "summer"], "fabric": "lawn", "price": 6500, "tags": ["unstitched", "embroidered", "3-piece"], "style": "eastern", "image": "https://pk.khaadi.com/on/demandware.static/-/Sites-khaadi-master-catalog/default/dw3a57601f/images/hi-res/a22-26-118ff2_multi_1.jpg", "url": "https://pk.khaadi.com/fabrics-3-piece/A22-26-118FF2-VG_MULTI.html", "source": "https://www.trendcompare.pk/products/khaadi-a22-26-118ff2-vg-multi-html", "stock": "out"}, {"id": 3, "name": "Printed Lawn 3 Piece (A11-26-104FB2-VG)", "brand": "Khaadi", "category": "shalwar kameez", "colors": ["multi"], "occasion": ["casual", "office"], "mood": ["casual", "happy"], "season": ["spring", "summer"], "fabric": "lawn", "price": 5500, "tags": ["ready to wear", "printed", "3-piece"], "style": "eastern", "image": null, "url": null, "source": "https://www.trendcompare.pk/products/khaadi-a11-26-104fj1-vg-multi-html", "stock": "in"}, {"id": 4, "name": "Embroidered Organza Saree (MGL2603-ESM-PNK)", "brand": "Maria B", "category": "saree", "colors": ["pink"], "occasion": ["wedding", "party"], "mood": ["elegant", "romantic"], "season": ["spring", "fall", "winter"], "fabric": "organza", "price": 62990, "tags": ["formal", "embroidered", "wedding"], "style": "eastern", "image": "https://cdn.shopify.com/s/files/1/0620/8788/9062/files/MGLEF2603PinkFront_A.jpg?v=1765546934", "url": "https://www.mariab.pk/products/mgl-ef26-03-pink", "source": "https://www.trendcompare.pk/products/maria-b-mgl-ef26-03-pink", "stock": "in"}, {"id": 5, "name": "2 Pc Embroidered Lawn Suit (MB26119-ESM-SGR)", "brand": "Maria B", "category": "shalwar kameez", "colors": ["green"], "occasion": ["eid", "casual", "party"], "mood": ["happy", "elegant"], "season": ["spring", "summer"], "fabric": "lawn", "price": 8490, "tags": ["ready to wear", "embroidered", "2-piece"], "style": "eastern", "image": "https://cdn.shopify.com/s/files/1/0620/8788/9062/files/MB-CS26-119_2cfac273-9a34-43c7-94a0-2c0d2d6fb3d2.jpg?v=1774358291", "url": "https://www.mariab.pk/products/mb-cs26-119-sea-green", "source": "https://www.trendcompare.pk/products/maria-b-mb-cs26-119-sea-green", "stock": "out"}, {"id": 6, "name": "Multi Floral Printed Maxi Dress (WTOP26V30023)", "brand": "Sapphire", "category": "maxi", "colors": ["multi"], "occasion": ["casual", "party"], "mood": ["happy", "casual"], "season": ["spring", "summer"], "fabric": "printed", "price": 3745, "was": 7490, "tags": ["western", "printed", "summer"], "style": "western", "image": "https://pk.sapphireonline.pk/dw/image/v2/BKSB_PRD/on/demandware.static/-/Sites-sapphire-master-catalog/default/dw6b66823f/images/April26/6thApril26/WTOP26V30023_999_2.JPG", "url": "https://pk.sapphireonline.pk/products/WTOP26V30023_999.html", "source": "https://www.trendcompare.pk/products/sapphire-wtop26v30023-999-html", "stock": "out"}, {"id": 7, "name": "Mauve Dupatta (PBS26HMV159D)", "brand": "Sapphire", "category": "dupatta", "colors": ["purple"], "occasion": ["eid", "party", "casual"], "mood": ["elegant", "casual"], "season": ["fall", "winter"], "fabric": "blended", "price": 4590, "tags": ["ready to wear", "dupatta"], "style": "eastern", "image": null, "url": null, "source": "https://www.trendcompare.pk/products/sapphire-pbs26hmv159d-html", "stock": "in"}, {"id": 8, "name": "Garnet Mukesh Bridal (B-384)", "brand": "Sana Safinaz", "category": "bridal wear", "colors": ["maroon"], "occasion": ["wedding"], "mood": ["elegant", "bold"], "season": ["fall", "winter"], "fabric": "net", "price": 575000, "tags": ["bridal", "formal", "luxury"], "style": "eastern", "image": null, "url": null, "source": "https://www.trendcompare.pk/products/sana-safinaz-b-384-garnet-mukesh-bridal", "stock": "in"}, {"id": 9, "name": "Chiffon Gharara in Red — Shehnayi Official", "brand": "Laam", "category": "gharara", "colors": ["red"], "occasion": ["wedding", "party"], "mood": ["bold", "elegant"], "season": ["fall", "winter", "spring"], "fabric": "chiffon", "price": 19950, "was": 28500, "tags": ["formal", "wedding", "gharara"], "style": "eastern", "image": "https://cdn.shopify.com/s/files/1/2337/7003/files/media_image-13a4c90d6e614f15b9fb7a19a38a8332.jpg", "url": "https://laam.com/products/aqsa-4", "source": "https://www.trendcompare.pk/products/laam-aqsa-4", "stock": "out"}, {"id": 10, "name": "Chiffon Gharara in Ivory — Rangoon Clothing", "brand": "Laam", "category": "gharara", "colors": ["white"], "occasion": ["wedding", "eid"], "mood": ["elegant", "romantic"], "season": ["spring", "summer", "fall"], "fabric": "chiffon", "price": 18000, "tags": ["formal", "wedding", "gharara"], "style": "eastern", "image": null, "url": null, "source": "https://www.trendcompare.pk/products/laam-hooriya-white", "stock": "in"}, {"id": 11, "name": "Chiffon Sharara in White — Irha Faheem", "brand": "Laam", "category": "sharara", "colors": ["white"], "occasion": ["wedding", "eid"], "mood": ["elegant", "romantic"], "season": ["spring", "summer", "fall"], "fabric": "chiffon", "price": 14000, "tags": ["formal", "wedding", "sharara"], "style": "eastern", "image": null, "url": null, "source": "https://www.trendcompare.pk/products/laam-lumiere-0", "stock": "in"}, {"id": 12, "name": "Chiffon Sharara in Pistachio Green — Maherposh", "brand": "Laam", "category": "sharara", "colors": ["green"], "occasion": ["eid", "party", "wedding"], "mood": ["happy", "bold"], "season": ["spring", "summer"], "fabric": "chiffon", "price": 19850, "tags": ["formal", "sharara"], "style": "eastern", "image": null, "url": null, "source": "https://www.trendcompare.pk/products/laam-hm-1020-i-yagaana", "stock": "in"}, {"id": 13, "name": "Chiffon Gharara in Apple Green — Anum Jung", "brand": "Laam", "category": "gharara", "colors": ["green"], "occasion": ["eid", "party", "wedding"], "mood": ["happy", "romantic"], "season": ["spring", "summer"], "fabric": "chiffon", "price": 16300, "tags": ["formal", "gharara"], "style": "eastern", "image": null, "url": null, "source": "https://www.trendcompare.pk/products/laam-emb-216", "stock": "in"}, {"id": 14, "name": "Chiffon Gharara in Hot Pink — Awesome Collection", "brand": "Laam", "category": "gharara", "colors": ["pink"], "occasion": ["wedding", "party"], "mood": ["bold", "happy"], "season": ["fall", "winter", "spring"], "fabric": "chiffon", "price": 16000, "tags": ["formal", "wedding", "gharara"], "style": "eastern", "image": null, "url": null, "source": "https://www.trendcompare.pk/products/laam-shehnai-hotpink", "stock": "in"}, {"id": 15, "name": "Chiffon Gharara in Aquamarine — Ayesha Closet", "brand": "Laam", "category": "gharara", "colors": ["turquoise"], "occasion": ["wedding", "party", "eid"], "mood": ["elegant", "bold"], "season": ["spring", "summer"], "fabric": "chiffon", "price": 25000, "tags": ["formal", "wedding", "gharara"], "style": "eastern", "image": null, "url": null, "source": "https://www.trendcompare.pk/products/laam-sajjal-aqua", "stock": "in"}], "QUIZ": [{"q": "Pick a colour palette", "q_ur": "رنگوں کا انتخاب کریں", "opts": [{"t": "Soft pastels", "tags": ["romantic", "happy"]}, {"t": "Rich jewel tones", "tags": ["elegant", "bold"]}, {"t": "Monochrome & neutrals", "tags": ["confident", "casual"]}, {"t": "Bold brights & prints", "tags": ["bold", "happy"]}]}, {"q": "Your go-to occasion", "q_ur": "آپ کا پسندیدہ موقع", "opts": [{"t": "Everyday casual", "tags": ["casual", "happy"]}, {"t": "Formal events", "tags": ["confident", "elegant"]}, {"t": "Parties & nights out", "tags": ["bold", "romantic"]}, {"t": "Traditional functions", "tags": ["elegant", "bold"]}]}, {"q": "Silhouette you gravitate to", "q_ur": "آپ کو کون سا انداز پسند ہے", "opts": [{"t": "Flowy & relaxed", "tags": ["romantic", "casual"]}, {"t": "Fitted & structured", "tags": ["confident", "bold"]}, {"t": "Layered & eclectic", "tags": ["bold", "happy"]}, {"t": "Classic & timeless", "tags": ["elegant", "confident"]}]}, {"q": "Pick a fabric feel", "q_ur": "کپڑے کا احساس", "opts": [{"t": "Soft cotton & lawn", "tags": ["casual", "happy"]}, {"t": "Luxe silk & velvet", "tags": ["elegant", "romantic"]}, {"t": "Bold prints & nets", "tags": ["bold", "happy"]}, {"t": "Minimal, clean textures", "tags": ["confident", "casual"]}]}, {"q": "Your accessorising style", "q_ur": "ایکسیسریز کا انداز", "opts": [{"t": "Minimal, barely-there", "tags": ["confident", "casual"]}, {"t": "Statement pieces", "tags": ["bold", "elegant"]}, {"t": "Traditional jewellery", "tags": ["elegant", "romantic"]}, {"t": "Mixed & modern", "tags": ["happy", "bold"]}]}], "PERSONAS": [{"name": "Modern Minimalist", "tags": ["confident", "casual"], "desc": "Clean lines, neutral palettes, effortless everyday polish."}, {"name": "Classic Elegant", "tags": ["elegant", "confident"], "desc": "Timeless silhouettes worn with quiet, self-assured polish."}, {"name": "Boho Romantic", "tags": ["romantic", "happy"], "desc": "Soft, flowy, sentimental — dressing led by feeling, not trend."}, {"name": "Eclectic Trendsetter", "tags": ["bold", "happy"], "desc": "Prints, colour and mixed textures — never afraid to stand out."}, {"name": "Timeless Romantic", "tags": ["elegant", "romantic"], "desc": "Luxe fabrics and traditional detail, worn with quiet confidence."}, {"name": "Bold Maximalist", "tags": ["bold", "confident"], "desc": "Structured, statement-making, unapologetically striking."}], "TONES": {"fair_rosy": {"fitzpatrick": "I–II", "name": "Porcelain Rose", "hex": "#F1CFC0"}, "light_medium": {"fitzpatrick": "II–III", "name": "Light Ivory", "hex": "#E8C3A2"}, "warm_wheatish": {"fitzpatrick": "III", "name": "Warm Sand", "hex": "#D9A878"}, "medium_warm": {"fitzpatrick": "IV", "name": "Golden Wheat", "hex": "#C08A5B"}, "deep_golden": {"fitzpatrick": "V", "name": "Deep Caramel", "hex": "#9B6540"}, "deep_espresso": {"fitzpatrick": "VI", "name": "Rich Espresso", "hex": "#5E3A28"}}, "PALETTES": {"fair_rosy": {"recommend": ["navy", "burgundy", "forest_green", "silver", "lavender"], "avoid": ["orange", "mustard"]}, "light_medium": {"recommend": ["dusty_pink", "sage_green", "lavender", "gold", "teal"], "avoid": ["neon_yellow", "black"]}, "warm_wheatish": {"recommend": ["maroon", "mustard", "olive", "rust", "teal"], "avoid": ["pale_pink", "ash_grey"]}, "medium_warm": {"recommend": ["coral", "turquoise", "camel", "gold", "emerald"], "avoid": ["silver", "pale_pink"]}, "deep_golden": {"recommend": ["emerald", "royal_blue", "fuchsia", "gold", "white"], "avoid": ["mustard", "brown"]}, "deep_espresso": {"recommend": ["red", "cobalt_blue", "white", "gold", "orange"], "avoid": ["black", "dark_brown"]}}, "BUDGET": {"bounds": {"bridal": {"garment": [0.45, 0.65], "stitching": [0.12, 0.25], "accessories": [0.08, 0.2], "shoes": [0.05, 0.12]}, "eid": {"garment": [0.4, 0.6], "stitching": [0.12, 0.22], "accessories": [0.12, 0.25], "shoes": [0.08, 0.15]}, "party": {"garment": [0.35, 0.55], "stitching": [0.1, 0.2], "accessories": [0.15, 0.3], "shoes": [0.1, 0.18]}, "casual": {"garment": [0.4, 0.6], "stitching": [0.05, 0.15], "accessories": [0.15, 0.25], "shoes": [0.1, 0.2]}, "office": {"garment": [0.4, 0.6], "stitching": [0.08, 0.18], "accessories": [0.1, 0.22], "shoes": [0.12, 0.22]}}, "pref": {"bridal": {"garment": 0.55, "stitching": 0.2, "accessories": 0.15, "shoes": 0.1}, "eid": {"garment": 0.5, "stitching": 0.18, "accessories": 0.2, "shoes": 0.12}, "party": {"garment": 0.45, "stitching": 0.15, "accessories": 0.25, "shoes": 0.15}, "casual": {"garment": 0.55, "stitching": 0.1, "accessories": 0.2, "shoes": 0.15}, "office": {"garment": 0.5, "stitching": 0.12, "accessories": 0.16, "shoes": 0.22}}}, "VENDORS": [{"id": 1, "name": "Bismillah Tailors", "label": "Ladies & men's tailoring", "area": "Range Road", "city": "Rawalpindi", "lat": 33.605, "lng": 73.07, "trust": null, "specializations": ["shalwar kameez", "kurta", "dupatta", "maxi", "frock"], "source": "OLX Pakistan listing"}, {"id": 2, "name": "Muqadas Salai Center", "label": "Stitching centre", "area": "Chaklala", "city": "Rawalpindi", "lat": 33.609, "lng": 73.098, "trust": null, "specializations": ["shalwar kameez", "kurta", "dupatta", "maxi", "frock"], "source": "OLX Pakistan listing"}, {"id": 3, "name": "Expert Ladies Tailor", "label": "All kinds of ladies dresses", "area": "Peshawar Road", "city": "Rawalpindi", "lat": 33.6, "lng": 73.02, "trust": null, "specializations": ["shalwar kameez", "kurta", "dupatta", "maxi", "frock", "gharara", "sharara"], "source": "OLX Pakistan listing"}, {"id": 4, "name": "Ladies Tailor Service", "label": "Ladies stitching", "area": "Westridge", "city": "Rawalpindi", "lat": 33.61, "lng": 73.04, "trust": null, "specializations": ["shalwar kameez", "kurta", "dupatta", "maxi", "frock"], "source": "OLX Pakistan listing"}, {"id": 5, "name": "Ladies Dress Alteration Master", "label": "Alterations", "area": "Bahria Town", "city": "Islamabad", "lat": 33.52, "lng": 73.11, "trust": null, "specializations": ["alteration", "shalwar kameez", "kurta", "dupatta", "maxi", "frock"], "source": "OLX Pakistan listing"}, {"id": 6, "name": "Stitch Couture Ichhra", "label": "Ladies tailoring & stitching", "area": "Ichhra", "city": "Lahore", "lat": 31.533, "lng": 74.318, "trust": null, "specializations": ["shalwar kameez", "kurta", "dupatta", "maxi", "frock", "gharara", "sharara"], "source": "OLX Pakistan listing"}, {"id": 7, "name": "Usman Tailor", "label": "Tailoring", "area": "Singhpura", "city": "Lahore", "lat": 31.556, "lng": 74.39, "trust": null, "specializations": ["shalwar kameez", "kurta", "dupatta", "maxi", "frock"], "source": "OLX Pakistan listing"}, {"id": 8, "name": "Ladies Tailor (Prem Nagar)", "label": "Simple suits from Rs 650", "area": "Prem Nagar", "city": "Lahore", "lat": 31.533, "lng": 74.345, "trust": null, "specializations": ["shalwar kameez", "kurta", "dupatta", "maxi", "frock"], "source": "OLX Pakistan listing", "price_from": 650}, {"id": 9, "name": "Expert Ladies Tailor (Queens Road)", "label": "Ladies stitching", "area": "Queens Road", "city": "Lahore", "lat": 31.556, "lng": 74.33, "trust": null, "specializations": ["shalwar kameez", "kurta", "dupatta", "maxi", "frock"], "source": "OLX Pakistan listing"}, {"id": 10, "name": "City Style Ladies Tailor", "label": "Ladies tailoring", "area": "Jinnah Colony", "city": "Faisalabad", "lat": 31.415, "lng": 73.085, "trust": null, "specializations": ["shalwar kameez", "kurta", "dupatta", "maxi", "frock"], "source": "OLX Pakistan listing"}], "RELATED": {"gharara": ["lehenga", "sharara"], "sharara": ["gharara", "lehenga"], "lehenga": ["gharara", "sharara"], "saree": ["gown"], "gown": ["frock", "saree"], "frock": ["gown", "maxi"], "maxi": ["frock", "kurta"], "kurta": ["maxi", "shalwar kameez"], "shalwar kameez": ["kurta"], "bridal wear": ["gharara", "lehenga", "sharara"], "formal wear": ["gharara", "gown", "sharara"], "dupatta": ["shalwar kameez"]}, "GLOSSARY": {"سبز": "green", "hara": "green", "ہرا": "green", "سرخ": "red", "laal": "red", "lal": "red", "لال": "red", "نیلا": "blue", "neela": "blue", "نیلی": "blue", "کالا": "black", "kala": "black", "سفید": "white", "safed": "white", "گلابی": "pink", "gulabi": "pink", "سنہری": "gold", "sunehri": "gold", "پیلا": "yellow", "peela": "yellow", "جامنی": "purple", "jamni": "purple", "نارنجی": "orange", "فیروزی": "turquoise", "firozi": "turquoise", "میرون": "maroon", "چاندی": "silver", "chandi": "silver", "لہنگا": "lehenga", "lehnga": "lehenga", "lengha": "lehenga", "غرارہ": "gharara", "شرارہ": "sharara", "ساڑھی": "saree", "sari": "saree", "دوپٹہ": "dupatta", "duppata": "dupatta", "dopatta": "dupatta", "قمیض": "kameez", "شلوار": "shalwar", "کرتا": "kurta", "کرتی": "kurta", "فراک": "frock", "گاؤن": "gown", "عبایا": "abaya", "جوڑا": "suit", "jora": "suit", "لان": "lawn", "ریشم": "silk", "resham": "silk", "شیفون": "chiffon", "مخمل": "velvet", "کاٹن": "cotton", "آرگنزا": "organza", "جارجٹ": "georgette", "لنن": "linen", "شادی": "wedding", "shadi": "wedding", "عید": "eid", "پارٹی": "party", "دفتر": "office", "mehndi": "wedding", "مہندی": "wedding", "بارات": "wedding", "ولیمہ": "wedding", "سردی": "winter", "سردیوں": "winter", "garmi": "summer", "گرمی": "summer", "گرمیوں": "summer", "خوش": "happy", "khush": "happy", "نفیس": "elegant", "عام": "casual", "بولڈ": "bold", "کے": "", "لیے": "", "کا": "", "کی": "", "چاہیے": "", "مجھے": "", "ke": "", "liye": "", "ka": "", "ki": "", "mujhe": "", "chahiye": "", "wala": ""}, "VOCAB": {"colors": ["red", "blue", "green", "black", "white", "pink", "gold", "maroon", "yellow", "purple", "orange", "silver", "navy", "peach", "turquoise", "multi"], "occasion": ["wedding", "eid", "party", "office", "casual"], "mood": ["happy", "elegant", "casual", "bold", "romantic", "confident"], "season": ["summer", "winter", "spring", "fall"], "fabric": ["lawn", "chiffon", "silk", "organza", "cotton", "velvet", "net", "georgette", "linen", "chikankari"], "category": ["bridal", "lehenga", "gharara", "sharara", "saree", "gown", "kurta", "dupatta", "frock", "maxi", "abaya", "peplum", "kameez", "shalwar"]}, "ALIASES": {"autumn": "fall", "bridal": "wedding", "formal": "office", "festive": "eid", "daily": "casual", "everyday": "casual"}, "COLOR_FAMILY": {"navy": "navy", "burgundy": "maroon", "forest_green": "green", "silver": "silver", "dusty_pink": "pink", "sage_green": "green", "lavender": "purple", "gold": "gold", "maroon": "maroon", "mustard": "yellow", "olive": "green", "rust": "orange", "teal": "turquoise", "coral": "peach", "turquoise": "turquoise", "camel": "gold", "emerald": "green", "royal_blue": "blue", "fuchsia": "pink", "white": "white", "red": "red", "cobalt_blue": "blue", "orange": "orange", "pale_pink": "pink", "ash_grey": "silver", "neon_yellow": "yellow", "black": "black", "brown": "maroon", "dark_brown": "black"}, "FULL": ["abaya", "bridal wear", "formal wear", "frock", "gharara", "gown", "lehenga", "maxi", "saree", "sharara"], "BOTTOMS": {"kurta": "straight trousers or cigarette pants", "shalwar kameez": "matching shalwar / trousers", "peplum": "palazzo or straight trousers", "dupatta": "a plain kameez set"}, "ACCESSORIES": {"happy": ["jhumka earrings", "a bright potli clutch", "colourful bangles", "block heels"], "elegant": ["gold jhumkas", "an embroidered clutch", "a matching dupatta pin", "kolhapuri heels"], "casual": ["small studs", "a tote bag", "flat sandals", "a thin bracelet"], "bold": ["statement earrings", "a metallic clutch", "stacked bangles", "platform heels"]}, "BRANDS": ["Khaadi", "Laam", "Maria B", "Sana Safinaz", "Sapphire"], "AREAS": {"Islamabad": ["F-6 Super Market", "F-7 Jinnah Super", "F-8", "G-9", "G-11", "I-8", "Blue Area", "Bahria Town", "DHA Phase 2", "Saidpur"], "Rawalpindi": ["Saddar", "Raja Bazaar", "Commercial Market", "Satellite Town", "Chaklala Scheme", "Bahria Town", "Westridge", "Peshawar Road"], "Lahore": ["Gulberg", "Liberty Market", "DHA Phase 5", "Johar Town", "Model Town", "Anarkali", "Ichhra", "Packages Mall", "Shahdara"], "Karachi": ["Clifton", "DHA Phase 6", "Gulshan-e-Iqbal", "Saddar", "North Nazimabad", "Tariq Road", "Bahadurabad", "Gulistan-e-Johar"], "Faisalabad": ["D Ground", "Jinnah Colony", "Susan Road", "Peoples Colony", "Satiana Road", "Millat Chowk"]}, "BRAND_REGISTRY": [{"name": "Laam", "site": "laam.com", "description": "Marketplace of independent boutiques (formal, bridal)", "status": "listed", "products": 7}, {"name": "Khaadi", "site": "khaadi.com", "description": "Lawn, unstitched, pret and festive wear", "status": "listed", "products": 3}, {"name": "Maria B", "site": "mariab.pk", "description": "Lawn, pret, formal and bridal couture", "status": "listed", "products": 2}, {"name": "Sapphire", "site": "pk.sapphireonline.pk", "description": "Pret, unstitched, western and accessories", "status": "listed", "products": 2}, {"name": "Sana Safinaz", "site": "sanasafinaz.com", "description": "Luxury lawn, formals and bridal", "status": "listed", "products": 1}, {"name": "Alkaram Studio", "site": "alkaramstudio.com", "description": "Lawn, formal and ready to wear", "status": "listed", "products": 0}, {"name": "Asim Jofa", "site": "asimjofa.com", "description": "Luxury lawn and formals", "status": "listed", "products": 0}, {"name": "Beechtree", "site": "beechtree.pk", "description": "Lawn, pret and festive wear", "status": "listed", "products": 0}, {"name": "Bonanza Satrangi", "site": "bonanzasatrangi.com", "description": "Unstitched and festive wear", "status": "listed", "products": 0}, {"name": "Cross Stitch", "site": "crossstitch.pk", "description": "Unstitched and pret", "status": "listed", "products": 0}, {"name": "Edenrobe", "site": "edenrobe.com", "description": "Pret, unstitched and western", "status": "listed", "products": 0}, {"name": "Gul Ahmed", "site": "gulahmedshop.com", "description": "Lawn, chiffon, khaddar and ideas pret", "status": "listed", "products": 0}, {"name": "J.", "site": "junaidjamshed.com", "description": "Pret, unstitched, fragrance", "status": "listed", "products": 0}, {"name": "Limelight", "site": "limelight.pk", "description": "Pret, western and modest wear", "status": "listed", "products": 0}, {"name": "Nishat Linen", "site": "nishatlinen.com", "description": "Unstitched, pret and home", "status": "listed", "products": 0}, {"name": "Zara Shahjahan", "site": "zarashahjahan.com", "description": "Luxury lawn and formals", "status": "listed", "products": 0}], "CITIES": {"Islamabad": [33.6844, 73.0479], "Rawalpindi": [33.5651, 73.0169], "Lahore": [31.5204, 74.3587], "Karachi": [24.8607, 67.0011], "Faisalabad": [31.4504, 73.135]}, "MAX_KM": 25.0, "UNRATED": 60, "PRICES_AS_OF": "1 Dec 2026", "OCCASIONS": ["wedding", "eid", "party", "office", "casual"], "SEASONS": ["spring", "summer", "fall", "winter"], "CURRENT_SEASON": "winter", "CONSENT": {"face": {"en": "To find your skin tone, FitCheck analyses a face photo. It is processed temporarily and deleted straight after — only the result (tone name and colour palette) is saved to your Style DNA. You can withdraw consent or delete this data anytime in Profile > Privacy.", "ur": "آپ کا اسکن ٹون جاننے کے لیے فٹ چیک چہرے کی تصویر کا تجزیہ کرتا ہے۔ تصویر عارضی طور پر پروسیس ہو کر فوراً حذف ہو جاتی ہے — صرف نتیجہ (ٹون کا نام اور رنگوں کا پیلیٹ) آپ کے اسٹائل ڈی این اے میں محفوظ ہوتا ہے۔ پروفائل > پرائیویسی میں رضامندی واپس لی جا سکتی ہے۔"}, "voice": {"en": "To search by voice, FitCheck sends your recording (up to 30 seconds) for transcription. It is deleted as soon as it becomes text and is never saved. You can withdraw consent anytime in Profile > Privacy.", "ur": "آواز سے تلاش کے لیے فٹ چیک آپ کی ریکارڈنگ (زیادہ سے زیادہ 30 سیکنڈ) ٹرانسکرپشن کے لیے بھیجتا ہے۔ ٹیکسٹ بنتے ہی ریکارڈنگ حذف ہو جاتی ہے۔ آپ پروفائل > پرائیویسی میں رضامندی واپس لے سکتی ہیں۔"}}};
const SHELL = '<div class="fc-m5"><div class="tabs" data-r="tabs"></div><div class="screen" data-r="screen"></div><div data-r="layer"></div></div>';
const CSS = `.fc-m5 { --bg:#FCF3F0; --bg2:#F8E7E3; --blush:#F4DAD7; --blush-deep:#E9C5C3; --card:#fff; --char:#55554F; --char-dark:#3E3D39; --ink:#2B2523; --muted:#938580; --line:#EDDCD8;
    --gold:#C79A3B; --gold-soft:#F8E8BE; --danger:#C8473F; --ok:#3F7D5C; --serif:'Playfair Display','Times New Roman',serif; --sans:'Inter',system-ui,sans-serif; --urdu:'Noto Nastaliq Urdu','Jameel Noori Nastaleeq',serif; }
.fc-m5, .fc-m5 * { box-sizing:border-box; }
.fc-m5 button { font-family:inherit; }
.fc-m5 .urdu { font-family:var(--urdu); line-height:1.9; }
.fc-m5 { position:relative; width:100%; max-width:430px; height:100%; background:var(--bg); overflow:hidden; display:flex; flex-direction:column; box-shadow:0 0 40px rgba(70,40,35,.12); padding-top:env(safe-area-inset-top); }
.fc-m5 .circle-btn { width:34px; height:34px; border-radius:50%; border:1px solid var(--line); background:#fff; display:flex; align-items:center; justify-content:center; cursor:pointer; font-size:14px; color:var(--char); position:relative; }
.fc-m5 .screen { flex:1; overflow-y:auto; padding:2px 16px 24px; }
.fc-m5 .screen::-webkit-scrollbar { width:0 }
.fc-m5 h2.t { font-family:var(--serif); font-size:24px; margin:6px 0 2px; color:var(--char-dark); font-weight:600; }
.fc-m5 h3.t { font-family:var(--serif); font-size:17px; margin:16px 0 8px; color:var(--char-dark); display:flex; justify-content:space-between; align-items:baseline; font-weight:600; }
.fc-m5 h3.t a { font-family:var(--sans); font-size:9.5px; letter-spacing:.12em; color:var(--muted); font-weight:700; cursor:pointer; }
.fc-m5 .sub { font-size:12px; color:var(--muted); margin:0 0 10px; line-height:1.5; }
.fc-m5 .tiny { font-size:10.5px; color:var(--muted); line-height:1.5; }
.fc-m5 .searchbar { display:flex; align-items:center; gap:8px; background:#fff; border:1px solid var(--line); border-radius:24px; padding:5px 6px 5px 14px; }
.fc-m5 .searchbar input { flex:1; border:none; outline:none; font-size:13px; background:transparent; min-width:0; color:var(--ink); }
.fc-m5 .searchbar input.urdu { font-family:var(--urdu) }
.fc-m5 .ibtn { width:32px; height:32px; border-radius:50%; border:none; background:var(--bg2); cursor:pointer; font-size:14px; flex-shrink:0; }
.fc-m5 .ibtn.rec { background:var(--danger); color:#fff; }
.fc-m5 .langrow { display:flex; justify-content:space-between; align-items:center; margin:8px 2px; font-size:11px; color:var(--muted); }
.fc-m5 .seg { display:inline-flex; background:var(--bg2); border-radius:16px; padding:2px; }
.fc-m5 .seg button { border:none; background:none; padding:4px 11px; border-radius:13px; font-size:11px; font-weight:700; cursor:pointer; color:var(--muted); }
.fc-m5 .seg button.on { background:var(--char); color:#fff; }
.fc-m5 .subnav { display:flex; gap:6px; overflow-x:auto; padding:2px 0 10px; scrollbar-width:none; }
.fc-m5 .subnav::-webkit-scrollbar { display:none }
.fc-m5 .pill { white-space:nowrap; background:#fff; border:1px solid var(--line); color:var(--muted); border-radius:18px; padding:7px 13px; font-size:11.5px; font-weight:600; cursor:pointer; }
.fc-m5 .pill.on { background:var(--char); border-color:var(--char); color:#fff; }
.fc-m5 .filters { display:flex; gap:7px; overflow-x:auto; padding:2px 0 6px; scrollbar-width:none; }
.fc-m5 .filters select { appearance:none; border:1px solid var(--line); background:#fff; border-radius:18px; padding:7px 26px 7px 12px; font-size:11.5px; font-weight:600; color:var(--char-dark); font-family:inherit; background-image:linear-gradient(45deg,transparent 50%,#938580 50%),linear-gradient(135deg,#938580 50%,transparent 50%); background-position:calc(100% - 14px) 14px,calc(100% - 9px) 14px; background-size:5px 5px,5px 5px; background-repeat:no-repeat; }
.fc-m5 .filters select.on { border-color:var(--char); background-color:var(--blush); }
.fc-m5 .grid { display:grid; grid-template-columns:1fr 1fr; gap:11px; }
.fc-m5 .grid.one { grid-template-columns:1fr; }
.fc-m5 .tile { background:#fff; border:1px solid var(--line); border-radius:18px; overflow:hidden; cursor:pointer; position:relative; }
.fc-m5 .tile .img { height:128px; display:flex; align-items:center; justify-content:center; font-size:46px; position:relative; }
.fc-m5 .badge { position:absolute; left:8px; bottom:8px; background:rgba(60,55,50,.82); color:#fff; font-size:8.5px; letter-spacing:.06em; font-weight:700; padding:3px 8px; border-radius:10px; }
.fc-m5 .badge.top { background:var(--gold); }
.fc-m5 .heart { position:absolute; top:8px; right:8px; width:26px; height:26px; border-radius:50%; background:rgba(255,255,255,.9); border:none; cursor:pointer; font-size:13px; color:var(--char); }
.fc-m5 .heart.on { color:#D6395A; }
.fc-m5 .tile .bd { padding:9px 11px 11px; }
.fc-m5 .tile .nm { font-family:var(--serif); font-size:13px; font-weight:600; line-height:1.25; }
.fc-m5 .tile .pr { font-size:11px; color:var(--muted); margin-top:3px; font-weight:600; }
.fc-m5 .count { font-size:10px; font-weight:700; color:var(--gold); letter-spacing:.05em; }
.fc-m5 .moods { display:flex; justify-content:space-between; margin:10px 4px 6px; }
.fc-m5 .mood { text-align:center; cursor:pointer; font-size:10.5px; font-weight:600; color:var(--muted); }
.fc-m5 .mood .c { width:56px; height:56px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:22px; margin:0 auto 5px; background:var(--bg2); border:2px solid transparent; }
.fc-m5 .mood.on .c { border-color:var(--char); }
.fc-m5 .mood.on { color:var(--char-dark) }
.fc-m5 .chiprow { display:flex; flex-wrap:wrap; gap:6px; margin:5px 0 8px; }
.fc-m5 .btn { width:100%; border:none; border-radius:26px; padding:13px; font-size:12.5px; font-weight:700; letter-spacing:.07em; cursor:pointer; background:var(--char); color:#fff; }
.fc-m5 .btn.ghost { background:#fff; color:var(--char-dark); border:1px solid var(--line); }
.fc-m5 .btn:disabled { opacity:.45 }
.fc-m5 .card { background:#fff; border:1px solid var(--line); border-radius:18px; padding:14px; margin-bottom:11px; }
.fc-m5 .row { display:flex; align-items:center; gap:10px; }
.fc-m5 .kv { display:flex; justify-content:space-between; font-size:12px; padding:6px 0; border-bottom:1px solid var(--line); }
.fc-m5 .kv:last-child { border:none }
.fc-m5 .kv b { font-weight:600 }
.fc-m5 .photo { position:relative; border-radius:22px; overflow:hidden; background:linear-gradient(160deg,#EBD8D2,#D9BDB4); aspect-ratio:4/5; display:flex; align-items:center; justify-content:center; }
.fc-m5 .photo canvas, .fc-m5 .photo video, .fc-m5 .photo img { width:100%; height:100%; object-fit:cover; display:block; position:absolute; inset:0; }
.fc-m5 .photo .ph { position:relative; text-align:center; color:var(--char); font-size:12px; padding:0 30px; }
.fc-m5 .scan { position:absolute; left:0; right:0; height:3px; background:linear-gradient(90deg,transparent,#fff,transparent); box-shadow:0 0 14px #fff; animation:fcm5scan 1.3s ease-in-out infinite; z-index:3; }
.fc-m5 .tag { position:absolute; top:12px; left:12px; z-index:4; background:rgba(255,255,255,.92); border-radius:14px; padding:5px 12px; font-size:10.5px; font-weight:600; }
.fc-m5 .infos { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:11px; }
.fc-m5 .info { background:#fff; border:1px solid var(--line); border-radius:16px; padding:11px 13px; }
.fc-m5 .info small { display:block; font-size:8.5px; letter-spacing:.14em; color:var(--muted); font-weight:700; margin-bottom:4px; }
.fc-m5 .info b { font-family:var(--serif); font-size:15px; display:flex; gap:8px; align-items:center; }
.fc-m5 .sw { width:16px; height:16px; border-radius:50%; border:1px solid rgba(0,0,0,.1); display:inline-block; flex-shrink:0 }
.fc-m5 .swrow { display:flex; gap:10px; flex-wrap:wrap; margin:6px 0 4px; }
.fc-m5 .swatch { text-align:center; cursor:pointer; font-size:9px; color:var(--muted); width:50px; }
.fc-m5 .swatch i { display:block; width:38px; height:38px; border-radius:50%; margin:0 auto 4px; border:2px solid #fff; box-shadow:0 0 0 1px var(--line); }
.fc-m5 .swatch.avoid i { opacity:.55; position:relative; }
.fc-m5 .swatch.avoid i::after { content:'×'; position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:#fff; font-size:20px; font-style:normal; }
.fc-m5 .bar { height:11px; border-radius:6px; background:var(--bg2); overflow:hidden; margin:5px 0 3px; }
.fc-m5 .bar i { display:block; height:100%; background:var(--char); border-radius:6px; transition:width .5s; }
.fc-m5 .quizq { font-family:var(--serif); font-size:19px; margin:12px 0 12px; color:var(--char-dark); }
.fc-m5 .opt { display:block; width:100%; text-align:start; background:#fff; border:1px solid var(--line); border-radius:16px; padding:13px 14px; margin-bottom:9px; font-size:13px; font-weight:600; cursor:pointer; color:var(--ink); }
.fc-m5 .opt:hover { background:var(--blush) }
.fc-m5 .persona { background:linear-gradient(160deg,#F8E3DE,#EFCFCB); border-radius:22px; padding:20px; text-align:center; }
.fc-m5 .persona h2 { font-family:var(--serif); font-size:24px; margin:6px 0; color:var(--char-dark); }
.fc-m5 input.f, .fc-m5 select.f { border:1px solid var(--line); border-radius:14px; padding:11px 13px; font-size:13px; width:100%; background:#fff; font-family:inherit; color:var(--ink); }
.fc-m5 label.l { font-size:9.5px; letter-spacing:.12em; text-transform:uppercase; color:var(--muted); font-weight:700; display:block; margin:10px 0 5px; }
.fc-m5 .vend { display:flex; align-items:center; gap:10px; padding:9px 0; border-bottom:1px solid var(--line); }
.fc-m5 .vend:last-child { border:none }
.fc-m5 .vend .tr { margin-left:auto; text-align:end; }
.fc-m5 .trust { background:var(--gold-soft); color:#8A6410; font-weight:700; font-size:10.5px; border-radius:12px; padding:3px 9px; display:inline-block; }
.fc-m5 .vend small { color:var(--muted); font-size:10.5px }
.fc-m5 .vend b { font-size:12.5px }
.fc-m5 .overlay { position:absolute; inset:0; background:rgba(43,37,35,.45); z-index:40; display:flex; align-items:flex-end; }
.fc-m5 .sheet { background:var(--bg); width:100%; border-radius:26px 26px 0 0; padding:20px 18px 24px; max-height:88%; overflow-y:auto; }
.fc-m5 .sheet h3 { font-family:var(--serif); margin:0 0 6px; font-size:19px; color:var(--char-dark); }
.fc-m5 .sheet p { font-size:12.5px; line-height:1.6; color:var(--muted); margin:0 0 14px; }
.fc-m5 .toast { position:absolute; left:50%; bottom:96px; transform:translateX(-50%); background:var(--char-dark); color:#fff; padding:8px 14px; border-radius:18px; font-size:11.5px; z-index:60; max-width:85%; text-align:center; }
.fc-m5 .avatar-big { width:84px; height:84px; border-radius:50%; margin:6px auto 8px; background:linear-gradient(135deg,#E9B8A3,#C98B7A); display:flex; align-items:center; justify-content:center; color:#fff; font-size:32px; font-family:var(--serif); border:3px solid #fff; box-shadow:0 4px 14px rgba(0,0,0,.15); }
.fc-m5 .fb { display:flex; gap:8px; align-items:center; font-size:11px; color:var(--muted); margin-top:8px; }
.fc-m5 .fb button { border:1px solid var(--line); background:#fff; border-radius:12px; padding:3px 10px; cursor:pointer }
.fc-m5 .fb button.on { background:var(--blush) }
.fc-m5 .eyebrow { font-size:10px; letter-spacing:.16em; text-transform:uppercase; color:var(--gold); font-weight:700; }
.fc-m5 .pass { color:var(--ok);font-weight:700 }
.fc-m5 .fail { color:var(--danger);font-weight:700 }
.fc-m5 .na { color:var(--muted) }
@keyframes fcm5scan{ 0%{top:8%} 50%{top:90%} 100%{top:8%} }
.fc-m5 .tcard { display:flex; gap:11px; background:#fff; border:1px solid var(--line); border-radius:16px; padding:10px; margin-bottom:10px; cursor:pointer; } .fc-m5 .tph { position:relative; width:76px; height:76px; border-radius:12px; overflow:hidden; background:linear-gradient(160deg,#EBD8D2,#D9BDB4); display:flex; align-items:center; justify-content:center; font-size:26px; flex-shrink:0; } .fc-m5 .tph img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; } .fc-m5 .tbd { min-width:0; flex:1; } .fc-m5 .tn { font-family:var(--serif); font-weight:600; font-size:14px; } .fc-m5 .ts { font-size:11px; color:var(--muted); margin:2px 0 4px; overflow:hidden; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; } .fc-m5 .tm { font-size:11px; color:var(--char-dark); } .fc-m5 .pbadge { display:inline-block; background:var(--gold-soft); color:#8A6410; font-family:var(--sans); font-size:9px; font-weight:700; border-radius:9px; padding:1px 7px; vertical-align:middle; } .fc-m5 .loc-row { display:flex; gap:8px; align-items:center; } .fc-m5 .sugg { padding:9px 4px; font-size:12px; border-bottom:1px solid var(--line); cursor:pointer; } .fc-m5 .sugg:hover { background:var(--blush); } .fc-m5 .bcard { background:#fff; border:1px solid var(--line); border-radius:16px; padding:12px; text-align:center; } .fc-m5 .blogo { position:relative; width:52px; height:52px; border-radius:50%; background:var(--blush); margin:0 auto 8px; display:flex; align-items:center; justify-content:center; font-family:var(--serif); font-size:22px; overflow:hidden; } .fc-m5 .blogo img { position:absolute; inset:6px; width:calc(100% - 12px); height:calc(100% - 12px); object-fit:contain; background:#fff; border-radius:50%; } .fc-m5 .bn2 { font-family:var(--serif); font-weight:600; font-size:14px; } .fc-m5 .bst { font-size:9.5px; font-weight:700; letter-spacing:.06em; color:var(--muted); margin-top:2px; } .fc-m5 .bst.p { color:#8A6410; } .fc-m5 .vend { }
.fc-m5 .tile .img { height:auto; aspect-ratio:3/4; overflow:hidden; } .fc-m5 .tile .img img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; } .fc-m5 .ph-emoji { position:relative; filter:drop-shadow(0 2px 4px rgba(0,0,0,.25)); } .fc-m5 .ph-emoji.big { font-size:64px; } .fc-m5 .tile .bn { font-size:9px; letter-spacing:.14em; text-transform:uppercase; color:var(--gold); font-weight:700; margin-bottom:2px; } .fc-m5 .tile .pr s { color:var(--muted); font-weight:400; font-size:10px; } .fc-m5 .stk { position:absolute; left:8px; top:8px; background:rgba(255,255,255,.92); color:var(--danger); font-size:8.5px; font-weight:700; padding:3px 8px; border-radius:10px; z-index:2; } .fc-m5 .tile .badge, .fc-m5 .tile .heart { z-index:2; } .fc-m5 .hero { position:relative; height:300px; border-radius:18px; overflow:hidden; display:flex; align-items:center; justify-content:center; margin-bottom:12px; } .fc-m5 .xbtn { position:absolute; top:10px; right:10px; z-index:3; width:32px; height:32px; border-radius:50%; border:none; background:rgba(255,255,255,.92); cursor:pointer; font-size:14px; } .fc-m5 .sheet a.btn { box-sizing:border-box; }
.fc-m5 { color:var(--ink); font-family:var(--sans); }
.fc-m5 .eyebrow { font-size:10px; letter-spacing:.16em; text-transform:uppercase; color:var(--gold); font-weight:700; }
.fc-m5 .tabs { padding:12px 16px 0; flex-shrink:0; }
.fc-m5 .subnav { padding-bottom:6px; }
.fc-m5 .toast { bottom:24px; }`;
function injectCSS() { if (!document.getElementById('fc-m5-css')) { const s = document.createElement('style'); s.id = 'fc-m5-css'; s.textContent = CSS; document.head.appendChild(s); } }


function mountImpl(container, host) {
  host = host || {};
  container.innerHTML = SHELL;
  const root = container.querySelector('.fc-m5');
  const D = M5_DATA; const $ = (id) => root.querySelector('[data-r="' + id + '"]'); const esc = (s) => { const d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; };
  const cap = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase()); const pkr = (n) => 'Rs. ' + n.toLocaleString('en-US');
  const mem = {}; const store = { get(k) { try { const v = localStorage.getItem(k); if (v !== null) return JSON.parse(v); } catch (e) {} return k in mem ? JSON.parse(mem[k]) : null; }, set(k, v) { const s = JSON.stringify(v); mem[k] = s; try { localStorage.setItem(k, s); } catch (e) {} }, del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) {} } };
  const EMOJI = { 'bridal wear':'👰', 'formal wear':'👗', lehenga:'👗', gharara:'👘', sharara:'👘', saree:'🥻', gown:'👰', kurta:'👕', 'shalwar kameez':'👚', dupatta:'🧣', frock:'👗', maxi:'👗', abaya:'🥻', peplum:'👗' };
  const HEX = { red:'#C23B3B', blue:'#3A6EA5', green:'#3F7D5C', black:'#2A2320', white:'#F5F0EC', pink:'#E1A6BC', gold:'#C9A44C', maroon:'#6B2737', yellow:'#E0C24A', purple:'#6C4A85', orange:'#D97B3F', silver:'#C7C2BC', navy:'#2E3B55', peach:'#E9B39A', turquoise:'#3FA6A0', multi:'#B98BA0' };
  const PAL_HEX = { navy:'#2E3B55', burgundy:'#6B1F33', forest_green:'#2F5D3F', silver:'#C7C2BC', lavender:'#B7A6D6', dusty_pink:'#D8A5B0', sage_green:'#A3B59A', gold:'#C9A44C', teal:'#2F7F80', maroon:'#6B2737', mustard:'#D1A92E', olive:'#7A7A3A', rust:'#B5562B', coral:'#EE7F6B', turquoise:'#3FA6A0', camel:'#C19A6B', emerald:'#1F7A5A', royal_blue:'#2850B0', fuchsia:'#C2307F', white:'#F5F0EC', red:'#C23B3B', cobalt_blue:'#1F4FA0', orange:'#D97B3F', pale_pink:'#F2D3DA', ash_grey:'#B3B0AD', neon_yellow:'#E9F23C', black:'#2A2320', brown:'#6B4A32', dark_brown:'#3E2A1E' };
  const T = { en:{ tailors:'Tailors', brands:'Brands', foryou:'For You', saved:'Saved', search:'Search', mood:'Mood', skin:'Skin Tone', dna:'Style DNA', budget:'Budget', ph:'Describe your outfit', curated:'Curated Looks', items:'items', color:'Color', occasion:'Occasion', budgetF:'Budget', any:'Any' },
              ur:{ tailors:'درزی', brands:'برانڈز', foryou:'آپ کے لیے', saved:'محفوظ', search:'تلاش', mood:'موڈ', skin:'اسکن ٹون', dna:'اسٹائل ڈی این اے', budget:'بجٹ', ph:'اپنا آؤٹ فٹ بیان کریں', curated:'منتخب لُکس', items:'آئٹمز', color:'رنگ', occasion:'موقع', budgetF:'بجٹ', any:'کوئی بھی' } };
  const BUDGETS = [['', 'Any'], ['0-5000', 'Under Rs. 5,000'], ['5000-15000', 'Rs. 5,000 – 15,000'], ['15000-30000', 'Rs. 15,000 – 30,000'], ['30000-', 'Above Rs. 30,000']];

  // ================= state =================
  const ALL_SCREENS = ['foryou', 'search', 'brands', 'mood', 'skin', 'dna', 'budget', 'tailors', 'saved'];
  const SCREENS = (host.screens && host.screens.length ? host.screens : ALL_SCREENS).filter((s) => ALL_SCREENS.includes(s));
  const S = { reg: !host.isGuest, lang: host.language === 'ur' ? 'ur' : 'en', sub: (host.screen && SCREENS.includes(host.screen)) ? host.screen : SCREENS[0], q: '', filters: { color: '', occasion: '', budget: '', brand: '' }, profile: {}, wish: [], consent: { face: false, voice: false }, rate: {},
              mood: 'elegant', occ: '', season: D.CURRENT_SEASON, pref: 'both', look: null, quiz: { i: 0, ans: [] }, budgetState: { total: 30000, occ: 'eid', plan: null }, colorSel: null, skinPhase: 'idle', photoSrc: null, lastItem: null, results: null };
  const userId = host.userId || 'anonymous'; const KEY = 'fc.m5:' + userId; let VENDORS = D.VENDORS; const persist = () => { store.set(KEY, { profile: S.profile, wish: S.wish, consent: S.consent, pref: S.pref, budgetPlan: S.budgetState.plan });
    if (host.onProfileChange) host.onProfileChange({ ...S.profile, style_preference: S.pref }); if (host.onWishlistChange) host.onWishlistChange(S.wish.slice()); };
  const saved = store.get(KEY); if (saved) { S.profile = saved.profile || {}; S.wish = saved.wish || []; S.consent = saved.consent || S.consent; S.pref = saved.pref || 'both'; S.budgetState.plan = saved.budgetPlan || null; }
  if (host.initialProfile) S.profile = { ...host.initialProfile }; if (host.initialWishlist) S.wish = host.initialWishlist.slice();
  if (host.getVendors) Promise.resolve(host.getVendors()).then((v) => { if (Array.isArray(v) && v.length) { VENDORS = v; render(); } }).catch(() => {});
  const tr = (k) => T[S.lang][k];
  const emit = (target, payload, label) => { if (host.onNavigate) host.onNavigate(target, payload); else toast('Hand-off to ' + label + ' (host app not connected)'); };

  // ================= NLP: normalise Urdu / Roman-Urdu / English (query_normalizer.py) =================
  function normalize(q) {
    const toks = (q.replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x06F0).toLowerCase().match(/[\u0600-\u06FF]+|[a-z']+|\d[\d,]*/g) || []).map((t) => (t in D.GLOSSARY ? D.GLOSSARY[t] : t)).filter(Boolean).map((t) => D.ALIASES[t] || t);
    const attrs = { colors: [], occasion: [], mood: [], season: [], fabric: [], category: [], brand: [], budget_max: null };
    toks.forEach((t) => { if (/^\d/.test(t)) { const n = parseInt(t.replace(/,/g, ''), 10); if (n >= 500) attrs.budget_max = n; return; } for (const k of Object.keys(D.VOCAB)) if (D.VOCAB[k].includes(t) && !attrs[k].includes(t)) attrs[k].push(t); });
    const eng = toks.join(' '); attrs.brand = D.BRANDS.filter((b) => new RegExp('(?<![a-z])' + b.toLowerCase().replace(/ /g, '\\s+') + '(?![a-z])').test(eng));
    return { english: eng, attrs };
  }
  const fam = (c) => D.COLOR_FAMILY[c] || c;
  function personalization(it) {
    const p = S.profile; let s = 0; const why = []; if (!S.reg) return [0, []];
    const rec = (p.recommended || []).map(fam), avoid = (p.avoid || []).map(fam);
    if (rec.some((c) => it.colors.includes(c))) { s += .35; why.push('flatters your skin tone'); }
    if (avoid.some((c) => it.colors.includes(c)) && !rec.some((c) => it.colors.includes(c))) s -= .15;
    if (p.personaTags && p.personaTags.some((t) => it.mood.includes(t))) { s += .30; why.push('fits your Style DNA (' + p.persona + ')'); }
    const liked = S.wish.map((id) => D.CATALOG.find((c) => c.id === id)).filter(Boolean);
    if (liked.some((l) => l.colors.some((c) => it.colors.includes(c)) || l.category === it.category)) { s += .20; why.push('similar to looks you saved'); }
    if (S.pref !== 'both' && it.style === S.pref) s += .15;
    return [Math.max(0, Math.min(1, s)), why];
  }
  function attrScore(it, a) {
    const spec = [['colors', it.colors, 2.5, 'matches your colour'], ['occasion', it.occasion, 2, 'fits the occasion'], ['mood', it.mood, 1.5, 'matches the mood'], ['season', it.season, 1, 'suits the season'], ['fabric', [it.fabric], 1.5, 'in your fabric'], ['category', [it.category, ...it.category.split(' ')], 2.5, 'the garment you asked for'], ['brand', [it.brand.toLowerCase()], 2.5, 'from the brand you named']];
    let got = 0, tot = 0; const why = []; for (const [k, have, w, m] of spec) { const want = a[k] || []; if (!want.length) continue; tot += w; if (want.some((x) => have.includes(x))) { got += w; why.push(m); } }
    return [tot ? got / tot : null, why];
  }
  function passes(it, f) {
    if (f.color && !it.colors.includes(fam(f.color))) return false; if (f.occasion && !it.occasion.includes(f.occasion)) return false; if (f.brand && it.brand !== f.brand) return false;
    if (f.budget) { const [lo, hi] = f.budget.split('-'); if (lo && it.price < +lo) return false; if (hi && it.price > +hi) return false; } if (f.max_price && it.price > f.max_price) return false; return true;
  }
  function search(query, filters) {
    const n = normalize(query); const f = { ...filters }; if (n.attrs.budget_max && !f.budget) f.max_price = n.attrs.budget_max;
    return D.CATALOG.filter((it) => passes(it, f)).map((it) => { let [a, aw] = attrScore(it, n.attrs); const [p, pw] = personalization(it); if (a === null) a = .5; const m = .85 * a + .15 * p; return { it, m, pct: Math.round(m * 100), why: [...aw, ...pw].length ? [...aw, ...pw] : ['broadly matches your search'] }; }).sort((x, y) => y.m - x.m);
  }
  function forYou() { const p = S.profile; const has = S.reg && (p.persona || (p.recommended || []).length || S.wish.length);
    const r = D.CATALOG.map((it) => { const [pers, why] = personalization(it); const base = has ? .55 + .45 * pers : .70 - (it.id % 7) * .01; return { it, m: base, pct: Math.round(base * 100), why: why.length ? why : ['curated by FitCheck AI'] }; }).sort((a, b) => b.m - a.m).slice(0, 8); return { has, r }; }

  // ================= vendors (vendor_match_service.py) — real distance from the user's location or city centre =================
  let userLoc = host.location ? [host.location.lat, host.location.lng] : null; let userCity = host.city || 'Islamabad'; let usingDevice = !!userLoc;
  const hav = (a, b, c, d) => { const r = (x) => x * Math.PI / 180, p = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(p)); };
  const vDist = (v) => { const here = userLoc || D.CITIES[userCity] || D.CITIES.Islamabad; return v.lat != null ? hav(here[0], here[1], v.lat, v.lng) : (v.distance_km != null ? v.distance_km : D.MAX_KM); };
  function vendorScore(v, it, d) { const prox = Math.max(0, 1 - d / D.MAX_KM); const sp = new Set(v.specializations); const rel = D.RELATED[it.category] || [];
    let s = sp.has(it.category) ? 1 : rel.some((r) => sp.has(r)) ? .55 : .15; if (it.tags.includes('bridal') && sp.has('bridal')) s = 1; const trust = v.trust != null ? v.trust : (v.rating ? v.rating * 20 : D.UNRATED); return .4 * prox + .35 * s + .25 * trust / 100; }
  function matchVendors(it, n = 3) { const sc = VENDORS.map((v) => { const d = vDist(v); return { ...v, dist: d, pct: Math.round(vendorScore(v, it, d) * 100) }; });
    const near = sc.filter((v) => v.dist <= D.MAX_KM); const pool = near.length ? near : sc.sort((x, y) => x.dist - y.dist).slice(0, n).map((v) => ({ ...v, far: true })); return pool.sort((x, y) => y.pct - x.pct).slice(0, n); }
  const geoHint = () => `<div class="tiny" style="margin:6px 0 10px">Distances from ${usingDevice ? 'your location' : esc(userCity) + ' city centre'} · <a data-act="geo" style="color:var(--gold);font-weight:700;cursor:pointer">📍 Use my location</a></div>`;
  const vendHTML = (list) => (list.length ? list.map((v) => `<div class="vend" data-act="tl-open" data-id="${esc(v.id)}" style="cursor:pointer"><div class="circle-btn" style="font-size:12px">🧵</div><div><b>${esc(v.name)}</b>${v.partner ? ' <span class="pbadge">✔ Partner</span>' : ''}<br><small>${esc(v.type || v.label || '')} · ${esc(v.address || [v.area, v.city].filter(Boolean).join(', ') || '')}</small></div><div class="tr"><span class="trust">${v.rating ? '★ ' + v.rating.toFixed(1) : (v.trust != null ? v.trust + ' trust' : 'Unrated')}</span><br><small>${v.dist.toFixed(1)} km · ${v.pct}% match</small></div></div>`).join('') + (list.some((v) => v.far) ? '<p class="tiny">No vendors near you yet — showing the closest. Try the Tailors screen to search another area.</p>' : '') : '<p class="tiny">No vendors found nearby yet — open the Tailors screen to search an area.</p>');

  // ================= mood engine (mood_outfit_service.py) =================
  function curate() {
    const rows = D.CATALOG.map((it) => { let got = 0, tot = 3; if (it.mood.includes(S.mood)) got += 3; if (S.occ) { tot += 2; if (it.occasion.includes(S.occ)) got += 2; } tot += 1.5; if (it.season.includes(S.season)) got += 1.5;
      if (S.pref !== 'both') { tot += 1.5; if (it.style === S.pref) got += 1.5; } const [p, pw] = personalization(it); const m = Math.min(1, .85 * got / tot + .15 * p);
      const why = []; if (it.mood.includes(S.mood)) why.push('matches your ' + S.mood + ' mood'); if (S.occ && it.occasion.includes(S.occ)) why.push('fits the occasion'); if (it.season.includes(S.season)) why.push('suits the season'); return { it, m, pct: Math.round(m * 100), why: [...why, ...pw].length ? [...why, ...pw] : ['broadly matches your mood'] }; }).sort((a, b) => b.m - a.m).slice(0, 6);
    const main = rows[0].it, full = D.FULL.includes(main.category);
    S.look = { rows, main, full, bottom: D.BOTTOMS[main.category] || 'matching bottoms', acc: D.ACCESSORIES[S.mood].slice(0, 3), }; S.lastItem = main;
  }

  // ================= budget (budget_optimizer_service.py — LP in backend; same bounds here) =================
  function budgetPlan(total, occ) {
    const B = D.BUDGET.bounds[occ], P = D.BUDGET.pref[occ], cats = Object.keys(B); let a = {}; cats.forEach((c) => { a[c] = Math.min(B[c][1] * total, Math.max(B[c][0] * total, P[c] * total)); });
    for (let k = 0; k < 40; k++) { const diff = total - cats.reduce((s, c) => s + a[c], 0); if (Math.abs(diff) < .5) break; const free = cats.filter((c) => diff > 0 ? a[c] < B[c][1] * total - 1e-6 : a[c] > B[c][0] * total + 1e-6); if (!free.length) break; const w = free.reduce((s, c) => s + P[c], 0); free.forEach((c) => { a[c] = Math.min(B[c][1] * total, Math.max(B[c][0] * total, a[c] + diff * P[c] / w)); }); }
    const out = {}; cats.forEach((c) => { out[c] = Math.floor(a[c] / 50) * 50; }); out.garment += total - cats.reduce((s, c) => s + out[c], 0); return out;
  }

  // ================= skin tone (ITA — skin_tone_service.py fallback) =================
  const lin = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
  function rgb2lab(r, g, b) { r = lin(r); g = lin(g); b = lin(b); let x = (.4124 * r + .3576 * g + .1805 * b) / .95047, y = .2126 * r + .7152 * g + .0722 * b, z = (.0193 * r + .1192 * g + .9505 * b) / 1.08883; const f = (t) => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]; }
  async function analyzeSkin(src) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    const c = document.createElement('canvas'); const sc = 260 / Math.max(img.width, img.height); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
    let box = { x: c.width * .3, y: c.height * .18, w: c.width * .4, h: c.height * .4 };
    if ('FaceDetector' in window) { try { const f = await new window.FaceDetector({ fastMode: true }).detect(c); if (f[0]) { const b = f[0].boundingBox; box = { x: b.x, y: b.y, w: b.width, h: b.height }; } } catch (e) {} }
    const regs = [[.15, .48, .38, .72], [.62, .48, .85, .72], [.3, .12, .7, .28]]; const px = [];
    regs.forEach(([x0, y0, x1, y1]) => { const d = x.getImageData(Math.max(0, box.x + x0 * box.w), Math.max(0, box.y + y0 * box.h), Math.max(2, (x1 - x0) * box.w), Math.max(2, (y1 - y0) * box.h)).data; for (let i = 0; i < d.length; i += 4) { const [r, g, b] = [d[i], d[i + 1], d[i + 2]]; const cr = 128 + .5 * r - .4187 * g - .0813 * b, cb = 128 - .1687 * r - .3313 * g + .5 * b; if (cr > 135 && cr < 180 && cb > 85 && cb < 135) px.push([r, g, b]); } });
    c.width = c.height = 0;   // pixels discarded — nothing kept (SEC-1)
    if (px.length < 50) throw new Error('Could not find enough skin pixels — face the camera in daylight.');
    const med = [0, 1, 2].map((k) => px.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(px.length / 2)]); const [L, a, b] = rgb2lab(...med);
    const ita = Math.atan2(L - 50, Math.max(b, 1e-3)) * 180 / Math.PI; const under = b - a > 8 ? 'warm' : b - a < 2 ? 'cool' : 'neutral';
    const label = ita > 55 ? 'fair_rosy' : ita > 41 ? 'light_medium' : ita > 28 ? 'warm_wheatish' : ita > 10 ? 'medium_warm' : ita > -30 ? 'deep_golden' : 'deep_espresso';
    return { label, ita: Math.round(ita), under, swatch: `rgb(${med.join(',')})` };
  }

  // ================= helpers: UI =================
  let toastT; function toast(m) { const o = root.querySelector('.toast'); if (o) o.remove(); const e = document.createElement('div'); e.className = 'toast'; e.textContent = m; root.appendChild(e); clearTimeout(toastT); toastT = setTimeout(() => e.remove(), 2400); }
  const closeLayer = () => { $('layer').innerHTML = ''; };
  function register(why) {
    if (host.requireAccount) return host.requireAccount(why);        // host app opens its own sign-up (Module 1)
    $('layer').innerHTML = `<div class="overlay"><div class="sheet"><h3>Account needed</h3><p>${esc(why)}</p><button class="btn" data-r="rg-ok">OK</button></div></div>`; $('rg-ok').onclick = closeLayer; }
  async function askConsent(scope) {
    if (host.consent && host.consent.has && await host.consent.has(scope)) return true;
    if (host.consent && host.consent.request) return !!(await host.consent.request(scope, D.CONSENT[scope]));   // host shows its own consent prompt (FE-1.6)
    return askConsentBuiltIn(scope); }
  function askConsentBuiltIn(scope) { return new Promise((res) => { if (S.consent[scope]) return res(true); const txt = D.CONSENT[scope][S.lang === 'ur' ? 'ur' : 'en'];
    $('layer').innerHTML = `<div class="overlay"><div class="sheet" dir="${S.lang === 'ur' ? 'rtl' : 'ltr'}"><h3 class="${S.lang === 'ur' ? 'urdu' : ''}">${S.lang === 'ur' ? 'رضامندی' : (scope === 'face' ? 'Face-photo consent' : 'Voice consent')}</h3><p class="${S.lang === 'ur' ? 'urdu' : ''}">${esc(txt)}</p><button class="btn" data-r="c-ok">${S.lang === 'ur' ? 'اجازت دیں' : 'ALLOW'}</button><button class="btn ghost" data-r="c-no" style="margin-top:8px">${S.lang === 'ur' ? 'ابھی نہیں' : 'NOT NOW'}</button></div></div>`;
    $('c-ok').onclick = () => { S.consent[scope] = true; persist(); closeLayer(); res(true); }; $('c-no').onclick = () => { closeLayer(); res(false); }; }); }
  const tile = (r, o = {}) => { const it = r.it, fav = S.wish.includes(it.id); const bg = it.colors.map((c) => HEX[c] || '#ccc').join(','); const bgs = it.colors.length > 1 ? `linear-gradient(135deg,${bg})` : bg;
    const img = it.image ? `<img src="${esc(it.image)}" alt="${esc(it.brand + ' ' + it.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
    return `<div class="tile" data-act="open" data-id="${it.id}"><div class="img" style="background:${bgs}"><span class="ph-emoji">${EMOJI[it.category] || '👗'}</span>${img}
      <span class="badge ${o.top ? 'top' : ''}">${o.top ? '★ TOP MATCH' : '✦ AI MATCH ' + r.pct + '%'}</span><button class="heart ${fav ? 'on' : ''}" data-act="heart" data-id="${it.id}">${fav ? '♥' : '♡'}</button>${it.stock === 'out' ? '<span class="stk">Sold out at last check</span>' : ''}</div>
      <div class="bd"><div class="bn">${esc(it.brand)}</div><div class="nm">${esc(it.name)}</div><div class="pr">${pkr(it.price)}${it.was ? ` <s>${pkr(it.was)}</s>` : ''}</div></div></div>`; };

  // ================= tailors: nationwide discovery, area picker, details (vendor_discovery_service.py) =================
  S.tl = { radius: 5, sort: 'best', label: '', list: null, loading: false, tried: false, sugg: [], suggMsg: '', notice: '', live: false, hasRatings: false };
  const sampleToCanon = (v) => ({ ...v, id: 's' + v.id, type: 'Tailor', address: [v.area, v.city].filter(Boolean).join(', '), phone: null, whatsapp: null, website: null, hours: null, open_now: null, rating: null, reviews: null, photo: null,
    maps_url: 'https://www.google.com/maps/search/?api=1&query=' + v.lat + ',' + v.lng, partner: false });
  VENDORS = D.VENDORS.map(sampleToCanon);
  const OSM_KIND = { tailor: 'Tailor', boutique: 'Boutique', fabric: 'Fabric shop', clothes: 'Boutique' };
  const LADIES_SP = ['shalwar kameez', 'kurta', 'dupatta', 'maxi', 'frock'], BOUTIQUE_SP = LADIES_SP.concat(['gharara', 'sharara', 'bridal wear', 'formal wear', 'saree', 'gown']);
  const OSM = {   // built-in provider: OpenStreetMap — free, no key, covers all of Pakistan (coverage varies by area; no ratings)
    async geocode(q) { const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=pk&accept-language=en&q=' + encodeURIComponent(q)); if (!r.ok) throw new Error('geocode'); return (await r.json()).map((x) => ({ label: x.display_name, lat: +x.lat, lng: +x.lon })); },
    async nearby({ lat, lng, radiusKm }) {
      const R = Math.round(radiusKm * 1000), ar = '(around:' + R + ',' + lat + ',' + lng + ')';
      const parts = ['node', 'way'].map((k) => [['shop', 'tailor'], ['craft', 'tailor'], ['shop', 'boutique'], ['shop', 'fabric']].map(([a, b]) => k + '["' + a + '"="' + b + '"]' + ar + ';').join('')).join('');
      const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent('[out:json][timeout:25];(' + parts + ');out center tags 150;') });
      if (!r.ok) throw new Error('overpass');
      return (await r.json()).elements.map((el) => { const t = el.tags || {}, la = el.lat != null ? el.lat : (el.center || {}).lat, lo = el.lon != null ? el.lon : (el.center || {}).lon; if (la == null) return null;
        const kind = OSM_KIND[t.shop] || (t.craft === 'tailor' ? 'Tailor' : 'Boutique'), street = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ');
        return { id: 'osm:' + el.type + '/' + el.id, name: t.name || t['name:en'] || t.operator || kind + ' (unnamed)', type: kind, address: [street, t['addr:suburb'] || t['addr:neighbourhood'], t['addr:city']].filter(Boolean).join(', ') || null, area: t['addr:suburb'] || null, city: t['addr:city'] || null,
          lat: la, lng: lo, phone: t.phone || t['contact:phone'] || t.mobile || t['contact:mobile'] || null, whatsapp: t['contact:whatsapp'] || null, website: t.website || t['contact:website'] || null, hours: t.opening_hours || null, open_now: null, rating: null, reviews: null,
          photo: /^http/.test(t.image || '') ? t.image : null, maps_url: 'https://www.openstreetmap.org/' + el.type + '/' + el.id, source: 'OpenStreetMap contributors', partner: false, trust: null, specializations: kind === 'Boutique' ? BOUTIQUE_SP : LADIES_SP }; }).filter(Boolean);
    } };
  const provider = host.vendorProvider || OSM;   // a host can plug the FitCheck backend (/api/recommendations/vendors/*) for Google ratings and photos
  const tlCenter = () => userLoc || D.CITIES[userCity] || D.CITIES.Islamabad;
  const normName = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const completeness = (v) => ['phone', 'address', 'hours', 'website', 'photo'].filter((k) => v[k]).length / 5;
  function rankScore(v, radius) { const prox = Math.max(0, 1 - v.dist / Math.max(radius, 1)); let rt = .5; if (v.rating) { const n = v.reviews || 0; rt = ((v.rating * n + 3.8 * 10) / (n + 10)) / 5; } else if (v.trust != null) rt = v.trust / 100;
    return .40 * prox + .30 * rt + .15 * completeness(v) + .15 * (v.partner ? 1 : 0); }
  function sortTailors(list) { const s = S.tl.sort; return list.slice().sort(s === 'distance' ? (a, b) => a.dist - b.dist : s === 'rating' ? (a, b) => ((b.rating || (b.trust || 0) / 20) - (a.rating || (a.trust || 0) / 20)) || (a.dist - b.dist) : (a, b) => b.score - a.score); }
  async function loadTailors(o) {
    const [lat, lng] = tlCenter(); S.tl.loading = true; S.tl.notice = ''; S.tl.tried = true; if (!(o && o.silent) && S.sub === 'tailors') render();
    let list = [];
    try { list = await provider.nearby({ lat, lng, radiusKm: S.tl.radius }); S.tl.live = true; } catch (e) { S.tl.live = false; S.tl.notice = 'The live directory is not reachable right now (offline or busy), so a small set of sample listings is shown.'; list = D.VENDORS.map(sampleToCanon); }
    if (host.getVendors) { try { const pv = await host.getVendors(); if (Array.isArray(pv)) list = list.concat(pv.map((v) => ({ type: 'Tailor', source: 'FitCheck partner', ...v, partner: true }))); } catch (e) {} }
    const merged = []; list.forEach((v) => { const twin = merged.find((m) => normName(m.name) === normName(v.name) && hav(m.lat, m.lng, v.lat, v.lng) < .1); if (twin) { Object.keys(v).forEach((k) => { if ((twin[k] == null || twin[k] === '') && v[k] != null) twin[k] = v[k]; }); if (v.partner) twin.partner = true; } else merged.push({ ...v }); });
    const here = tlCenter(); merged.forEach((v) => { v.dist = hav(here[0], here[1], v.lat, v.lng); v.specializations = v.specializations && v.specializations.length ? v.specializations : LADIES_SP; });
    const within = merged.filter((v) => v.dist <= (S.tl.live ? S.tl.radius : Math.max(S.tl.radius, 25))); within.forEach((v) => { v.score = rankScore(v, S.tl.radius); });
    S.tl.list = sortTailors(within); S.tl.hasRatings = within.some((v) => v.rating); VENDORS = S.tl.list.length ? S.tl.list : VENDORS; S.tl.loading = false; if (S.sub === 'tailors') render();
  }
  const kmTxt = (d) => d < 1 ? Math.round(d * 1000) + ' m' : d.toFixed(1) + ' km';
  const ratingTxt = (v) => v.rating ? '★ ' + v.rating.toFixed(1) + (v.reviews ? ' (' + v.reviews + ')' : '') : (v.trust != null ? v.trust + ' trust' : 'No rating yet');
  const imgTag = (src, alt) => src ? `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
  function tailorsView() {
    const T_ = S.tl, here = T_.label || (usingDevice ? 'your location' : userCity + ' city centre'), areas = D.AREAS[userCity] || [];
    const chips = (arr, key, cur, fmt) => arr.map((x) => `<div class="pill ${cur === x ? 'on' : ''}" data-act="${key}" data-v="${x}">${fmt ? fmt(x) : x}</div>`).join('');
    let body;
    if (T_.loading) body = '<p class="sub" style="text-align:center;margin:26px 0">Searching tailors and boutiques around you…</p>';
    else if (!T_.list) body = '';
    else if (!T_.list.length) body = '<p class="sub" style="text-align:center;margin:20px 0">No tailors found within ' + T_.radius + ' km. Try a larger radius or another area.</p>';
    else body = T_.list.map((v) => `<div class="tcard" data-act="tl-open" data-id="${esc(v.id)}"><div class="tph"><span>🧵</span>${imgTag(v.photo, v.name)}</div><div class="tbd"><div class="tn">${esc(v.name)}${v.partner ? ' <span class="pbadge">✔ Partner</span>' : ''}</div>
      <div class="ts">${esc(v.type)} · ${esc(v.address || [v.area, v.city].filter(Boolean).join(', ') || 'Address not listed')}</div><div class="tm"><b>${esc(ratingTxt(v))}</b> · ${kmTxt(v.dist)}${v.open_now === true ? ' · <span style="color:var(--ok)">Open now</span>' : v.open_now === false ? ' · Closed' : ''}</div></div></div>`).join('');
    return `<h2 class="t">Tailors</h2><p class="sub">Tailors and boutiques around you or in any area of Pakistan — ranked by closeness, rating and partner status.</p>
      <div class="card"><div class="loc-row"><select class="f" data-r="tl-city">${Object.keys(D.CITIES).map((c) => `<option ${c === userCity ? 'selected' : ''}>${c}</option>`).join('')}</select><button class="btn ghost" data-act="tl-geo" style="width:auto;padding:11px 14px">📍 My location</button></div>
        <div class="searchbar" style="margin-top:9px"><span>📍</span><input data-r="tl-q" placeholder="Any area, e.g. G-9 Islamabad, Gulberg Lahore" dir="auto" value="${esc(T_.q || '')}"><button class="ibtn" data-act="tl-search">🔍</button></div>
        ${T_.suggMsg ? `<p class="tiny" style="margin:6px 4px 0">${esc(T_.suggMsg)}</p>` : ''}${T_.sugg.map((s, i) => `<div class="sugg" data-act="tl-pick" data-i="${i}">${esc(s.label)}</div>`).join('')}
        <div class="tiny" style="margin:10px 0 4px">Popular areas in ${esc(userCity)}</div><div class="chiprow" style="margin:0">${areas.map((a) => `<div class="pill" data-act="tl-area" data-v="${esc(a)}">${esc(a)}</div>`).join('')}</div></div>
      <div class="tiny" style="margin:2px 2px 6px">Showing tailors within <b>${T_.radius} km</b> of <b>${esc(here)}</b></div>
      <div class="chiprow">${chips([2, 5, 10, 25], 'tl-radius', T_.radius, (x) => x + ' km')}</div>
      <div class="chiprow" style="margin-top:0">${[['best', 'Best match'], ['rating', 'Top rated'], ['distance', 'Closest']].map(([k, l]) => `<div class="pill ${T_.sort === k ? 'on' : ''}" data-act="tl-sort" data-v="${k}">${l}</div>`).join('')}</div>
      ${T_.notice ? `<p class="tiny" style="color:var(--danger)">${esc(T_.notice)}</p>` : ''}${T_.list && T_.list.length && !T_.hasRatings ? '<p class="tiny">Ratings are not available from this directory (OpenStreetMap has none). Connect the FitCheck backend with a Google Places key for ratings and photos.</p>' : ''}
      ${body}`;
  }
  const waNum = (p) => { let n = (p || '').replace(/[^\d+]/g, '').replace(/^\+/, ''); if (n.startsWith('00')) n = n.slice(2); if (n.startsWith('0')) n = '92' + n.slice(1); return /^923\d{9}$/.test(n) ? n : null; };
  function tailorDetail(id) { S.detailId = null;
    const v = (S.tl.list || VENDORS).find((x) => String(x.id) === String(id)) || VENDORS.find((x) => String(x.id) === String(id)); if (!v) return;
    const wa = waNum(v.whatsapp || v.phone), dir = 'https://www.google.com/maps/dir/?api=1&destination=' + v.lat + ',' + v.lng, row = (k, val) => val ? `<div class="kv" style="align-items:flex-start"><span>${k}</span><b style="max-width:66%;text-align:end;white-space:pre-line;word-break:break-word">${val}</b></div>` : '';
    $('layer').innerHTML = `<div class="overlay" data-r="ov"><div class="sheet"><div class="hero" style="height:200px;background:linear-gradient(160deg,#EBD8D2,#D9BDB4)"><span class="ph-emoji big">🧵</span>${imgTag(v.photo, v.name) ? imgTag(v.photo, v.name).replace('<img ', '<img style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover" ') : ''}<button class="xbtn" data-r="d-close">✕</button></div>
      <div class="eyebrow">${esc(v.type)}${v.partner ? ' · ✔ FitCheck partner' : ''}</div><h3>${esc(v.name)}</h3><p style="margin-bottom:8px"><b style="color:var(--ink)">${esc(ratingTxt(v))}</b> · ${kmTxt(v.dist)} away${v.open_now === true ? ' · <span style="color:var(--ok)">Open now</span>' : ''}</p>
      <div class="card" style="padding:6px 14px">${row('Address', esc(v.address || [v.area, v.city].filter(Boolean).join(', ') || ''))}${row('Phone', v.phone ? `<a href="tel:${esc(v.phone.replace(/\s/g, ''))}" style="color:inherit">${esc(v.phone)}</a>` : '')}${row('WhatsApp', wa ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer" style="color:inherit">Chat on WhatsApp</a>` : '')}${row('Website', v.website ? `<a href="${esc(/^http/.test(v.website) ? v.website : 'https://' + v.website)}" target="_blank" rel="noopener noreferrer" style="color:inherit">${esc(v.website.replace(/^https?:\/\//, ''))}</a>` : '')}${row('Hours', esc(v.hours || ''))}${row('Trust score', v.trust != null ? esc(v.trust + ' / 100') : '')}${row('Source', esc(v.source || ''))}
        ${!(v.phone || v.website || v.hours || v.address) ? '<p class="tiny" style="margin:8px 0">This listing has no contact details yet.</p>' : ''}</div>
      <div class="row" style="margin-top:12px">${v.phone ? `<a class="btn" href="tel:${esc(v.phone.replace(/\s/g, ''))}" style="display:block;text-align:center;text-decoration:none">CALL</a>` : ''}<a class="btn ${v.phone ? 'ghost' : ''}" href="${dir}" target="_blank" rel="noopener noreferrer" style="display:block;text-align:center;text-decoration:none">DIRECTIONS</a></div>
      <div class="row" style="margin-top:8px"><button class="btn ghost" data-r="t-design">SEND MY DESIGN</button>${v.maps_url ? `<a class="btn ghost" href="${esc(v.maps_url)}" target="_blank" rel="noopener noreferrer" style="display:block;text-align:center;text-decoration:none">VIEW ON MAP</a>` : ''}</div>
      <p class="tiny" style="margin-top:10px">Details come from ${esc(v.source || 'public listings')}. Please confirm hours and prices with the shop; booking and payment happen directly with the tailor.</p></div></div>`;
    $('d-close').onclick = closeLayer; $('ov').onclick = (e) => { if (e.target.dataset.r === 'ov') closeLayer(); };
    $('t-design').onclick = () => { closeLayer(); emit('tailor_discovery', { vendor: v, action: 'send_design' }, 'Tailor (Module 8)'); };
  }
  function ensureVendors() { if (!S.tl.tried && !S.tl.loading) loadTailors({ silent: true }).then(() => { if ($('ov') && S.detailId) detail(S.detailId); }); }
  function bindTailors() {
    const c = $('tl-city'); if (c) c.addEventListener('change', () => { userCity = c.value; userLoc = null; usingDevice = false; S.tl.label = ''; S.tl.sugg = []; S.tl.list = null; loadTailors(); });
    const q = $('tl-q'); if (q) { q.addEventListener('input', () => { S.tl.q = q.value; }); q.addEventListener('keydown', (e) => { if (e.key === 'Enter') tlSearch(); }); }
    if (!S.tl.list && !S.tl.loading) loadTailors();
  }
  async function tlSearch(text) {
    const q = (text != null ? text : S.tl.q || '').trim(); if (!q) return; S.tl.suggMsg = 'Searching…'; S.tl.sugg = []; render();
    try { const res = await provider.geocode(/pakistan|islamabad|rawalpindi|lahore|karachi|faisalabad/i.test(q) ? q : q + ', ' + userCity); S.tl.sugg = res.slice(0, 5); S.tl.suggMsg = res.length ? 'Pick the right place:' : 'No match — try a bigger area name or a nearby landmark.'; if (text != null && res.length) return tlPick(0); }
    catch (e) { S.tl.suggMsg = 'Area search is unavailable offline — use “My location” or a city.'; } render();
  }
  function tlPick(i) { const s = S.tl.sugg[i]; if (!s) return; userLoc = [s.lat, s.lng]; usingDevice = false; S.tl.label = s.label.split(',').slice(0, 2).join(',').trim(); S.tl.q = ''; S.tl.sugg = []; S.tl.suggMsg = ''; S.tl.list = null; loadTailors(); }
  const TL_ACTIONS = (el) => ({
    'tl-open': () => tailorDetail(el.dataset.id), 'tl-radius': () => { S.tl.radius = +el.dataset.v; S.tl.list = null; loadTailors(); }, 'tl-sort': () => { S.tl.sort = el.dataset.v; if (S.tl.list) S.tl.list = sortTailors(S.tl.list); render(); },
    'tl-search': () => tlSearch(), 'tl-pick': () => tlPick(+el.dataset.i), 'tl-area': () => { S.tl.q = el.dataset.v; tlSearch(el.dataset.v + ', ' + userCity); },
    'tl-geo': () => { if (!navigator.geolocation) return toast('Location is not available here.'); navigator.geolocation.getCurrentPosition((p) => { userLoc = [p.coords.latitude, p.coords.longitude]; usingDevice = true; S.tl.label = 'your location'; S.tl.list = null; loadTailors(); }, () => toast('Location permission denied — choose a city or type an area.'), { timeout: 8000 }); },
    'brand-browse': () => { S.filters.brand = el.dataset.v; S.results = null; if (SCREENS.includes('search')) S.sub = 'search'; render(); },
  });
  // ----- brands: data-driven partner registry (partner brands first), not a fixed list in the UI
  let BRAND_LIST = D.BRAND_REGISTRY;
  if (host.getBrands) Promise.resolve(host.getBrands()).then((b) => { if (Array.isArray(b) && b.length) { BRAND_LIST = b; if (S.sub === 'brands') render(); } }).catch(() => {});
  function brandsView() {
    const card = (b) => `<div class="bcard"><div class="blogo"><span>${esc(b.name[0])}</span>${b.site ? imgTag('https://www.google.com/s2/favicons?domain=' + b.site + '&sz=128', b.name) : ''}</div><div class="bn2">${esc(b.name)}</div>
      <div class="bst ${b.status === 'partner' ? 'p' : ''}">${b.status === 'partner' ? '✔ FitCheck partner' : 'Listed brand'}</div><div class="tiny" style="margin:4px 0 8px;min-height:28px">${esc(b.description || '')}</div>
      ${b.products ? `<button class="btn" data-act="brand-browse" data-v="${esc(b.name)}" style="padding:9px;font-size:11px">BROWSE ${b.products} ITEM${b.products > 1 ? 'S' : ''}</button>` : `<div class="tiny">Catalogue coming soon</div>`}${b.site ? `<a href="https://${esc(b.site)}" target="_blank" rel="noopener noreferrer" class="tiny" style="display:block;margin-top:6px;color:var(--gold);font-weight:700;text-decoration:none">Visit site ↗</a>` : ''}</div>`;
    const partners = BRAND_LIST.filter((b) => b.status === 'partner'), others = BRAND_LIST.filter((b) => b.status !== 'partner');
    return `<h2 class="t">Brands</h2><p class="sub">Brands collaborating with FitCheck appear first. Other brands are listed from public information.</p>
      ${partners.length ? `<h3 class="t">Partner brands</h3><div class="grid">${partners.map(card).join('')}</div>` : '<p class="tiny">No brand has been marked as a partner yet — an administrator sets this in the Admin Panel.</p>'}
      <h3 class="t">Listed brands</h3><div class="grid">${others.map(card).join('')}</div>`;
  }

  // ================= screens =================
  const VIEWS = {};
  function foryouView() { const f = forYou();
    return `<h2 class="t ${S.lang === 'ur' ? 'urdu' : ''}">${tr('foryou')}</h2><p class="sub">${f.has ? 'Curated by FitCheck AI from your Style DNA, skin tone and saved looks' : (S.reg ? 'General curated outfits — take the Style DNA quiz or skin-tone scan to personalise this feed' : 'General curated outfits — sign up to personalise')}</p>
      <div class="grid">${f.r.map((r) => tile(r)).join('')}</div>`; }
  function savedView() { const wl = S.wish.map((id) => D.CATALOG.find((c) => c.id === id)).filter(Boolean);
    return `<h2 class="t ${S.lang === 'ur' ? 'urdu' : ''}">${tr('saved')}</h2>${wl.length ? `<div class="grid">${wl.map((it) => tile({ it, pct: 100 })).join('')}</div>` : '<p class="sub">Tap ♡ on any look to save it here.</p>'}`; }
  Object.assign(VIEWS, { foryou: foryouView, saved: savedView });
  function searchView() {
    const res = S.results || search(S.q, S.filters); const colors = ['red', 'blue', 'green', 'black', 'white', 'pink', 'gold', 'maroon', 'yellow', 'purple', 'orange', 'navy', 'peach', 'turquoise'];
    return `<div class="searchbar"><span>🔍</span><input data-r="q" class="${S.lang === 'ur' ? 'urdu' : ''}" value="${esc(S.q)}" placeholder="${esc(tr('ph'))}" dir="auto"><button class="ibtn ${listening ? 'rec' : ''}" data-act="mic">🎙</button></div>
      <div class="langrow"><span>Support for English &amp; اردو</span><div class="seg" data-r="lang-toggle"><button data-l="en" class="${S.lang === 'en' ? 'on' : ''}">EN</button><button data-l="ur" class="${S.lang === 'ur' ? 'on' : ''}">اردو</button></div></div>
      <div class="filters"><select data-f="color" class="${S.filters.color ? 'on' : ''}"><option value="">${tr('color')} ▾</option>${colors.map((c) => `<option value="${c}" ${S.filters.color === c ? 'selected' : ''}>${cap(c)}</option>`).join('')}</select>
        <select data-f="occasion" class="${S.filters.occasion ? 'on' : ''}"><option value="">${tr('occasion')} ▾</option>${D.OCCASIONS.map((o) => `<option value="${o}" ${S.filters.occasion === o ? 'selected' : ''}>${cap(o)}</option>`).join('')}</select>
        <select data-f="brand" class="${S.filters.brand ? 'on' : ''}"><option value="">Brand ▾</option>${D.BRANDS.map((b) => `<option value="${esc(b)}" ${S.filters.brand === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
        <select data-f="budget" class="${S.filters.budget ? 'on' : ''}"><option value="">${tr('budgetF')} ▾</option>${BUDGETS.slice(1).map(([v, l]) => `<option value="${v}" ${S.filters.budget === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="chiprow">${['khaadi lawn under 7000', 'سرخ غرارہ شادی کے لیے', 'maria b saree', 'chiffon sharara for eid'].map((h) => `<div class="pill ${/[\u0600-\u06FF]/.test(h) ? 'urdu' : ''}" data-act="hint" data-q="${esc(h)}">${esc(h)}</div>`).join('')}</div>
      <h3 class="t"><span class="${S.lang === 'ur' ? 'urdu' : ''}">${tr('curated')}</span><span class="count">${res.length} ${tr('items').toUpperCase()}</span></h3>
      ${res.length ? `<div class="grid">${res.map((r) => tile(r)).join('')}</div>` : '<p class="sub">No outfits match those filters — try removing one.</p>'}`; }

  function moodView() {
    const moods = [['happy', '☀️'], ['elegant', '✨'], ['casual', '☕'], ['bold', '⚡']]; const L = S.look;
    return `<h2 class="t">What's your mood today?</h2><p class="sub">Let AI curate the perfect ensemble for your vibe.</p>
      <div class="moods">${moods.map(([m, e]) => `<div class="mood ${S.mood === m ? 'on' : ''}" data-act="mood" data-m="${m}"><div class="c">${e}</div>${cap(m)}</div>`).join('')}</div>
      <label class="l">Occasion (optional)</label><div class="chiprow">${D.OCCASIONS.map((o) => `<div class="pill ${S.occ === o ? 'on' : ''}" data-act="occ" data-o="${o}">${cap(o)}</div>`).join('')}</div>
      <label class="l">Season (default: current)</label><div class="chiprow">${D.SEASONS.map((o) => `<div class="pill ${S.season === o ? 'on' : ''}" data-act="season" data-o="${o}">${cap(o)}${o === D.CURRENT_SEASON ? ' ·now' : ''}</div>`).join('')}</div>
      <label class="l">Style preference</label><div class="chiprow">${['both', 'eastern', 'western'].map((o) => `<div class="pill ${S.pref === o ? 'on' : ''}" data-act="pref" data-o="${o}">${cap(o)}</div>`).join('')}</div>
      <button class="btn" data-act="curate" style="margin:8px 0 14px">CURATE MY LOOK ✨</button>
      ${L ? `<div class="card"><div class="eyebrow" style="margin-bottom:8px">Your complete look</div>
        ${L.full ? `<div class="kv"><span>Full outfit</span><b>${esc(L.main.name)}</b></div>` : `<div class="kv"><span>Top</span><b>${esc(L.main.name)}</b></div><div class="kv"><span>Bottom</span><b>${esc(L.bottom)}</b></div>`}
        <div class="kv"><span>Accessories</span><b style="text-align:end;max-width:190px">${L.acc.join(', ')}</b></div>
        <div class="eyebrow" style="margin:12px 0 2px">Top 3 tailors near you (FE-5.8)</div>${vendHTML(matchVendors(L.main, 3))}${geoHint()}</div>
        <h3 class="t">AI Recommended for you</h3><div class="grid">${L.rows.map((r, i) => tile(r, { top: i === 0 })).join('')}</div>` : ''}`; }

  function skinView() {
    const p = S.profile; const tone = p.tone; let photo;
    if (S.skinPhase === 'scanning') photo = `<div class="photo"><img src="${S.photoSrc}" alt=""><div class="scan"></div><div class="tag">AI Scanning Skin…</div></div>`;
    else if (S.photoSrc && S.skinPhase === 'done') photo = `<div class="photo"><div class="ph">✔ Analysis complete<br><span class="tiny">Your photo has been discarded — only the tone result is kept.</span></div></div>`;
    else photo = `<div class="photo"><div class="ph">Take or upload a face photo<br><span class="tiny">Daylight · facing the camera · no filter</span></div></div>`;
    return `${photo}
      <div class="row" style="margin-top:11px"><button class="btn ghost" data-act="skin-cam" style="padding:11px">📷 CAMERA</button><button class="btn" data-act="skin-file" style="padding:11px">🖼 UPLOAD</button></div>
      ${tone ? `<div class="infos"><div class="info"><small>SKIN TONE</small><b><span class="sw" style="background:${tone.swatch}"></span>${esc(tone.name)}</b></div><div class="info"><small>FITZPATRICK</small><b>${esc(tone.fitz)}</b></div></div>
        <div class="card" style="margin-top:11px"><div class="kv"><span>Undertone</span><b>${cap(tone.under)}</b></div><div class="kv"><span>Method</span><b>${tone.method}</b></div></div>
        <h3 class="t">Your colour palette</h3><div class="tiny">Recommended — tap a colour to see outfits in it</div><div class="swatchrow swrow">${(p.recommended || []).map((c) => `<div class="swatch" data-act="color" data-c="${c}"><i style="background:${PAL_HEX[c] || '#ccc'}"></i>${cap(c.replace('_', ' '))}</div>`).join('')}</div>
        <div class="tiny" style="margin-top:6px">Use more carefully</div><div class="swrow">${(p.avoid || []).map((c) => `<div class="swatch avoid"><i style="background:${PAL_HEX[c] || '#ccc'}"></i>${cap(c.replace('_', ' '))}</div>`).join('')}</div>
        ${S.colorSel ? `<h3 class="t">Outfits in ${cap(S.colorSel.replace('_', ' '))}</h3><div class="grid">${search(fam(S.colorSel), { color: S.colorSel }).slice(0, 8).map((r) => tile(r)).join('') || '<p class="sub">No catalogue outfits in this colour yet.</p>'}</div>` : ''}
        <button class="btn ghost" data-act="delskin" style="margin-top:12px;color:var(--danger)">DELETE MY SKIN-TONE RESULT</button>
        <p class="tiny" style="margin-top:10px">Saved to your Style DNA. ${tone.method === 'ITA estimate' ? 'Demo estimate: median skin-pixel colour → Individual Typology Angle (ITA ' + tone.ita + '°). Production uses the CNN trained on Pakistani skin tones.' : ''}</p>` : `<p class="tiny" style="margin-top:12px">Your skin tone drives the palette and personalises search, mood looks and the For You feed. The photo is processed in your browser here and never stored.</p>`}`; }

  function dnaView() {
    if (S.quiz.i >= D.QUIZ.length) { const pr = S.profile; return `<div class="persona"><div class="eyebrow">Your Style DNA</div><h2>${esc(pr.persona)}</h2><p class="sub" style="margin:0 0 10px">${esc(pr.personaDesc)}</p><div class="chiprow" style="justify-content:center">${(pr.personaTags || []).map((t) => `<div class="pill on">${cap(t)}</div>`).join('')}</div></div>
      <p class="sub" style="margin-top:12px">Your For You feed on Home is now personalised to this persona.</p><button class="btn" data-act="goHome">SEE MY FEED</button><button class="btn ghost" data-act="retake" style="margin-top:8px">RETAKE QUIZ</button>`; }
    const q = D.QUIZ[S.quiz.i];
    return `<div class="bar"><i style="width:${S.quiz.i / D.QUIZ.length * 100}%"></i></div><div class="tiny">Question ${S.quiz.i + 1} of ${D.QUIZ.length}</div><div class="quizq ${S.lang === 'ur' ? 'urdu' : ''}">${esc(S.lang === 'ur' ? q.q_ur : q.q)}</div>${q.opts.map((o, i) => `<button class="opt" data-act="ans" data-i="${i}">${esc(o.t)}</button>`).join('')}`; }

  function budgetView() { const B = S.budgetState, plan = B.plan; const lab = { garment: 'Garment', stitching: 'Stitching', accessories: 'Accessories', shoes: 'Shoes' };
    return `<h2 class="t">Budget Optimizer</h2><p class="sub">Enter your total in PKR and the occasion — we split it across garment, stitching, accessories and shoes.</p>
      <label class="l">Total budget (PKR)</label><input class="f" data-r="b-total" type="number" min="3000" step="500" value="${B.total}"><label class="l">Occasion</label><select class="f" data-r="b-occ">${Object.keys(D.BUDGET.bounds).map((o) => `<option value="${o}" ${B.occ === o ? 'selected' : ''}>${cap(o)}</option>`).join('')}</select>
      <button class="btn" data-act="plan" style="margin:14px 0">OPTIMIZE SPEND PLAN</button>
      ${plan ? `<div class="card"><div class="eyebrow" style="margin-bottom:6px">${cap(plan.occ)} plan · ${pkr(plan.total)}</div>${Object.entries(plan.amounts).map(([k, v]) => `<div style="margin-bottom:8px"><div class="kv" style="border:none;padding:0"><span>${lab[k]}</span><b>${pkr(v)} · ${(v / plan.total * 100).toFixed(1)}%</b></div><div class="bar"><i style="width:${v / plan.total * 100}%"></i></div></div>`).join('')}
        <div class="kv"><span>Planned total</span><b>${pkr(Object.values(plan.amounts).reduce((a, b) => a + b, 0))}</b></div><div class="kv"><span>Within budget</span><b style="color:var(--ok)">✔ exactly ${pkr(plan.total)}</b></div></div>
        <p class="tiny">PKR only. Bounds come from vendor quote ranges that vendors update manually (LI-6); booking and payment happen off-platform (LI-7).</p>` : ''}`; }

  function detail(id) { const it = D.CATALOG.find((c) => c.id === id); S.lastItem = it; S.detailId = id; ensureVendors(); const r = (S.results || search(S.q, S.filters)).find((x) => x.it.id === id); const [, pw] = personalization(it);
    const why = r && r.why && r.why.length ? r.why : (pw.length ? pw : ['curated by FitCheck AI']); const bg = it.colors.map((c) => HEX[c] || '#ccc').join(',');
    const hero = it.image ? `<img src="${esc(it.image)}" alt="${esc(it.brand + ' ' + it.name)}" referrerpolicy="no-referrer" onerror="this.remove()" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : '';
    const link = it.url || it.source;
    $('layer').innerHTML = `<div class="overlay" data-r="ov"><div class="sheet"><div class="hero" style="background:${it.colors.length > 1 ? `linear-gradient(135deg,${bg})` : bg}"><span class="ph-emoji big">${EMOJI[it.category] || '👗'}</span>${hero}<button class="xbtn" data-r="d-close">✕</button></div>
      <div class="eyebrow">${esc(it.brand)}</div><h3>${esc(it.name)}</h3><p style="margin-bottom:6px">${cap(it.fabric)} · ${it.colors.map(cap).join(' / ')} · <b style="color:var(--ink)">${pkr(it.price)}</b>${it.was ? ` <s>${pkr(it.was)}</s>` : ''}</p>
      ${it.stock === 'out' ? '<p style="color:var(--danger);margin-bottom:8px">Sold out at last check — confirm availability on the brand site.</p>' : ''}
      <div class="eyebrow">Why this match?</div><p style="margin:4px 0 10px">${why.map((w) => '• ' + esc(w)).join('<br>')}</p>
      <div class="eyebrow">Tailors near you (FE-5.8)</div>${vendHTML(matchVendors(it, 3))}${geoHint()}
      <div class="row" style="margin-top:6px"><button class="btn" data-r="d-try">TRY ON</button><a class="btn ghost" href="${esc(link)}" target="_blank" rel="noopener noreferrer" style="display:block;text-align:center;text-decoration:none">${it.url ? 'VIEW ON ' + esc(it.brand.toUpperCase()) : 'VIEW LISTING'}</a></div>
      <p class="tiny" style="margin-top:10px">Prices as listed on TrendCompare.pk on ${esc(D.PRICES_AS_OF)} — they change often, so confirm on the brand site. Product images belong to their brands.</p></div></div>`;
    $('d-close').onclick = closeLayer; $('d-try').onclick = () => { closeLayer(); emit('virtual_tryon', { catalogId: it.id, garment: it, image: it.image }, 'Virtual Try-On (Module 3)'); }; $('ov').onclick = (e) => { if (e.target.dataset.r === 'ov') closeLayer(); }; }

  // ================= render + events =================
  function render() {
    VIEWS.search = searchView; VIEWS.mood = moodView; VIEWS.skin = skinView; VIEWS.dna = dnaView; VIEWS.budget = budgetView; VIEWS.tailors = tailorsView; VIEWS.brands = brandsView;
    $('tabs').innerHTML = SCREENS.length > 1 ? `<div class="subnav">${SCREENS.map((k) => `<div class="pill ${S.sub === k ? 'on' : ''} ${S.lang === 'ur' ? 'urdu' : ''}" data-act="sub" data-k="${k}">${tr(k)}</div>`).join('')}</div>` : '';
    $('screen').setAttribute('dir', S.lang === 'ur' ? 'rtl' : 'ltr');
    $('screen').innerHTML = VIEWS[S.sub](); if (S.sub === 'tailors') bindTailors();
    $('screen').querySelectorAll('select[data-f]').forEach((s) => s.addEventListener('change', () => { S.filters[s.dataset.f] = s.value; S.results = null; render(); }));
    const qi = $('q'); if (qi) { qi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { S.q = qi.value; S.results = null; render(); } }); qi.addEventListener('input', () => { qi.classList.toggle('urdu', /[\u0600-\u06FF]/.test(qi.value)); }); }
    $('screen').querySelectorAll('[data-r="lang-toggle"] button').forEach((b) => b.addEventListener('click', () => { setLanguage(b.dataset.l); }));
  }
  function setLanguage(l) { S.lang = l === 'ur' ? 'ur' : 'en'; if (host.onLanguageChange) host.onLanguageChange(S.lang); render(); }
  let listening = false, rec = null;
  async function voice() {
    if (!S.reg) return register('Voice search needs an account so we can record your consent.'); if (!(await askConsent('voice'))) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return toast('Voice not supported in this browser — production uses Whisper.');
    if (listening) { rec.stop(); return; } rec = new SR(); rec.lang = S.lang === 'ur' ? 'ur-PK' : 'en-US'; rec.onresult = (e) => { S.q = e.results[0][0].transcript; S.results = null; render(); }; rec.onend = () => { listening = false; render(); }; rec.onerror = (e) => toast('Voice: ' + e.error);
    try { rec.start(); listening = true; render(); } catch (e) { toast('Mic blocked in this preview.'); }
  }
  async function skinStart(mode) {
    if (!S.reg) return register('Skin-tone analysis uses a face photo, so you need an account first.'); if (!(await askConsent('face'))) return;
    const finish = async (src) => { S.photoSrc = src; S.skinPhase = 'scanning'; render(); await new Promise((r) => setTimeout(r, 1300));
      try { const r = await analyzeSkin(src); const meta = D.TONES[r.label], pal = D.PALETTES[r.label];
        S.profile.tone = { label: r.label, name: meta.name, fitz: meta.fitzpatrick, under: r.under, swatch: r.swatch, ita: r.ita, method: 'ITA estimate' }; S.profile.recommended = pal.recommend; S.profile.avoid = pal.avoid; S.colorSel = null; S.skinPhase = 'done'; S.photoSrc = 'x'; persist(); toast('Saved to your Style DNA'); }
      catch (e) { S.skinPhase = 'idle'; S.photoSrc = null; toast(e.message); } render(); };
    if (mode === 'file') { const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/jpeg,image/png'; f.onchange = () => { const file = f.files[0]; if (!file) return; if (file.size > 10 * 1024 * 1024) return toast('Photo must not exceed 10 MB.'); const rd = new FileReader(); rd.onload = (e) => finish(e.target.result); rd.readAsDataURL(file); }; f.click(); }
    else { $('layer').innerHTML = `<div class="overlay"><div class="sheet"><h3>Take a face photo</h3><video data-r="cam" autoplay playsinline muted style="width:100%;border-radius:16px;background:#000;aspect-ratio:3/4;object-fit:cover"></video><p data-r="cam-err" style="margin-top:8px"></p><button class="btn" data-r="cam-ok" disabled>CAPTURE</button><button class="btn ghost" data-r="cam-x" style="margin-top:8px">CANCEL</button></div></div>`;
      let st; const stop = () => st && st.getTracks().forEach((t) => t.stop()); $('cam-x').onclick = () => { stop(); closeLayer(); };
      try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } }); $('cam').srcObject = st; $('cam-ok').disabled = false; } catch (e) { $('cam-err').textContent = 'Camera unavailable here (' + (e.name || 'error') + ') — use Upload instead.'; }
      $('cam-ok').onclick = () => { const v = $('cam'), c = document.createElement('canvas'); c.width = v.videoWidth || 480; c.height = v.videoHeight || 640; c.getContext('2d').drawImage(v, 0, 0); const src = c.toDataURL('image/jpeg', .9); stop(); closeLayer(); finish(src); }; }
  }
  function wishToggle(id) { if (!S.reg) return register('Create an account to save looks to your profile.'); const i = S.wish.indexOf(id); if (i >= 0) S.wish.splice(i, 1); else S.wish.push(id); persist(); render(); }

  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return; const a = el.dataset.act; e.stopPropagation();
    if (a === 'heart') return wishToggle(+el.dataset.id); if (a === 'open') return detail(+el.dataset.id);
    const m = {
      ...TL_ACTIONS(el),
      geo: () => { if (!navigator.geolocation) return toast('Location is not available here.'); navigator.geolocation.getCurrentPosition((p) => { userLoc = [p.coords.latitude, p.coords.longitude]; usingDevice = true; S.tl.list = null; S.tl.tried = false; S.tl.label = 'your location'; if (S.sub === 'tailors') loadTailors(); else { ensureVendors(); if ($('ov') && S.detailId) detail(S.detailId); else render(); } }, () => toast('Location permission denied — using the city centre.'), { timeout: 8000 }); },
      goHome: () => { if (SCREENS.includes('foryou')) { S.sub = 'foryou'; render(); } else emit('home', {}, 'Home'); },
      sub: () => { S.sub = el.dataset.k; render(); }, hint: () => { S.q = el.dataset.q; S.results = null; render(); }, mic: voice,
      mood: () => { S.mood = el.dataset.m; render(); }, occ: () => { S.occ = S.occ === el.dataset.o ? '' : el.dataset.o; render(); }, season: () => { S.season = el.dataset.o; render(); }, pref: () => { S.pref = el.dataset.o; persist(); render(); },
      curate: () => { curate(); render(); }, 'skin-cam': () => skinStart('cam'), 'skin-file': () => skinStart('file'), color: () => { S.colorSel = el.dataset.c; render(); },
      ans: () => { if (!S.reg) return register('Create an account to save your Style DNA.'); S.quiz.ans.push(+el.dataset.i); S.quiz.i++; if (S.quiz.i >= D.QUIZ.length) { const tags = S.quiz.ans.map((c, i) => D.QUIZ[i].opts[c].tags); const cnt = {}; tags.flat().forEach((t) => { cnt[t] = (cnt[t] || 0) + 1; }); const ranked = D.PERSONAS.map((p, i) => [p, i]).sort((x, y) => (y[0].tags.reduce((s, t) => s + (cnt[t] || 0), 0) - x[0].tags.reduce((s, t) => s + (cnt[t] || 0), 0)) || x[1] - y[1]); const top = Object.entries(cnt).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, 2).map((x) => x[0]); S.profile.persona = ranked[0][0].name; S.profile.personaDesc = ranked[0][0].desc; S.profile.personaTags = top; persist(); } render(); },
      retake: () => { S.quiz = { i: 0, ans: [] }; render(); },
      plan: () => { const t = parseInt($('b-total').value, 10), o = $('b-occ').value; if (!(t >= 3000 && t <= 5000000)) return toast('Budget must be between Rs. 3,000 and Rs. 5,000,000.'); S.budgetState = { total: t, occ: o, plan: { total: t, occ: o, amounts: budgetPlan(t, o) } }; persist(); render(); },
      delskin: () => { delete S.profile.tone; delete S.profile.recommended; delete S.profile.avoid; S.skinPhase = 'idle'; S.photoSrc = null; persist(); toast('Skin-tone data deleted'); render(); } }[a]; if (m) m();
  });
  render();
  const api = { setLocation: (loc) => { userLoc = loc ? [loc.lat, loc.lng] : null; usingDevice = !!loc; render(); }, setCity: (c) => { userCity = c; render(); }, setLanguage, setGuest: (g) => { S.reg = !g; render(); }, goto: (s) => { if (SCREENS.includes(s)) { S.sub = s; render(); } },
    withdrawConsent: (scope) => { S.consent[scope] = false; persist(); if (scope === 'voice' && rec && listening) rec.stop(); }, destroy: () => { container.innerHTML = ''; } };
  return api;
}


function mount(container, host) { injectCSS(); return mountImpl(container, host); }
global.FitCheckModule5 = { mount, version: '1.0.0', screens: ['foryou', 'search', 'brands', 'mood', 'skin', 'dna', 'budget', 'tailors', 'saved'] };
})(window);
