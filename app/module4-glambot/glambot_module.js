/*!
     * FitCheck · Module 4 — Glam Bot (AI Fashion Chatbot & Voice Styling Assistant)   v1.0.0
     * SRS: FE-4.1 – FE-4.8, mockup M13.  Self-contained: no dependencies, no global CSS, nothing outside its container.
     *
     * WHAT THIS MODULE OWNS: the chat screen only — messages, quick-action chips, text/voice/photo input, conversation
     * history, and its own consent prompts. It does NOT include an app header, bottom navigation or any other module's screens.
     *
     * INTEGRATION (host app / Module 1 shell):
     *   const glam = FitCheckModule4.mount(containerElement, {
     *     userId:        'uid-from-module-1',            // keeps history per user
     *     language:      'en' | 'ur',                    // initial UI language
     *     onLanguageChange(lang) {},                     // keep the whole app in sync
     *     onNavigate(module, payload) {},                // hand-off: module = 'virtual_tryon' | 'dress_sketch' | 'hijab_styling' |
     *                                                    //   'tailor_discovery' | 'budget_optimizer' | 'recommendation' | 'skin_tone' |
     *                                                    //   'mood_outfit' | 'style_dna' | 'body_measurement' | 'brand_storefront'
     *                                                    // payload = { intent, entities:{garment,color,fabric,brand,budget}, text, image|null }
     *                                                    // (image is an in-memory data URL, never stored — forward it, then drop it)
     *     onRouted(info) {},                             // optional analytics: { intent, module, confidence, language, entities, clarify }
     *     consent: { has(scope)->bool|Promise, request(scope, textObj)->Promise<bool> },   // scope: 'voice' | 'image'; optional —
     *                                                    // omit to use the built-in bilingual consent sheet
     *     engine: 'rule' | 'llm'                         // default 'rule'
     *   });
     *   glam.setLanguage('ur'); glam.newChat(); glam.sendText('...'); glam.withdrawConsent('voice'); glam.destroy();
     *
     * PRODUCTION WIRING: this file runs the routing logic locally so the module can be built and tested alone. In the integrated app
     * the same decisions come from the FastAPI router in chat_router.py (POST /api/chat/message, /voice, /image, /threads, ...) —
     * replace the local route()/routeImage() calls and the localStorage thread store with those endpoints; the UI does not change.
     */
    (function (global) {
      'use strict';
      const GB_DATA = { "INTENTS": { "try_on": { "module": "virtual_tryon", "label": "Module 3 (Virtual Try-On)", "kws": [["try on", 0.8], ["try-on", 0.8], ["virtual try", 0.85], ["look on me", 0.8], ["show me in", 0.6], ["wear", 0.4], ["pehen kar", 0.8], ["try karo", 0.8], ["mujh par", 0.6], ["ٹرائی آن", 0.85], ["پہن کر", 0.8], ["مجھ پر", 0.6]] }, "sketch": { "module": "dress_sketch", "label": "Module 6 (Dress Sketch Generator)", "kws": [["sketch", 0.9], ["design", 0.6], ["dream outfit", 0.85], ["custom dress", 0.85], ["draw", 0.7], ["blueprint", 0.8], ["embroidery", 0.4], ["design banao", 0.85], ["naksha", 0.8], ["khaka", 0.8], ["ڈیزائن", 0.7], ["خاکہ", 0.85], ["اسکیچ", 0.9]] }, "hijab": { "module": "hijab_styling", "label": "Module 7 (Hijab & Modest Styling)", "kws": [["hijab", 0.9], ["modest", 0.8], ["draping", 0.8], ["drape", 0.7], ["scarf", 0.6], ["abaya", 0.5], ["حجاب", 0.9], ["اسکارف", 0.6], ["عبایا", 0.5], ["ڈریپ", 0.7]] }, "vendor": { "module": "tailor_discovery", "label": "Module 8 (Tailor Discovery)", "kws": [["tailor", 0.85], ["vendor", 0.8], ["boutique", 0.8], ["shop near", 0.75], ["near me", 0.6], ["stitch", 0.4], ["darzi", 0.9], ["درزی", 0.9], ["ٹیلر", 0.85], ["بوتیک", 0.8], ["قریب", 0.5]] }, "budget": { "module": "budget_optimizer", "label": "Module 5 (Budget Optimizer)", "kws": [["budget", 0.9], ["spend", 0.6], ["price range", 0.7], ["afford", 0.7], ["rupees", 0.6], ["pkr", 0.7], ["bajet", 0.9], ["paisay", 0.6], ["rupay", 0.6], ["sasta", 0.6], ["بجٹ", 0.9], ["روپے", 0.6], ["سستا", 0.6], ["قیمت", 0.5]] }, "skin_tone": { "module": "skin_tone", "label": "Module 5 (Skin Tone & Colour Palette)", "kws": [["skin tone", 0.92], ["undertone", 0.8], ["colors suit", 0.85], ["colours suit", 0.85], ["which color", 0.6], ["skin ka rang", 0.85], ["rang suit", 0.75], ["جلد کا رنگ", 0.9], ["اسکن ٹون", 0.92]] }, "body": { "module": "body_measurement", "label": "Module 2 (Body Measurements)", "kws": [["measurement", 0.85], ["body shape", 0.88], ["my size", 0.6], ["measure me", 0.88], ["naap", 0.85], ["ناپ", 0.85], ["باڈی شیپ", 0.88]] }, "mood": { "module": "mood_outfit", "label": "Module 5 (Mood-to-Outfit)", "kws": [["mood", 0.85], ["feeling", 0.5], ["i feel", 0.5], ["mood ke mutabiq", 0.9], ["موڈ", 0.85]] }, "style_dna": { "module": "style_dna", "label": "Module 5 (Style DNA)", "kws": [["style quiz", 0.92], ["style dna", 0.95], ["my style", 0.55], ["style persona", 0.9], ["اسٹائل کوئز", 0.92]] }, "brand": { "module": "brand_storefront", "label": "Module 9 (Designer Storefront)", "kws": [["khaadi", 0.85], ["sana safinaz", 0.85], ["zara shahjahan", 0.85], ["bonanza", 0.85], ["sapphire", 0.85], ["edenrobe", 0.85], ["gul ahmed", 0.85], ["maria b", 0.85], ["nishat", 0.85], ["alkaram", 0.85], ["brand", 0.7], ["storefront", 0.9], ["designer collection", 0.85], ["verified designer", 0.9], ["برانڈ", 0.8]] }, "outfit_search": { "module": "recommendation", "label": "Module 5 (Recommendation Engine)", "kws": [["show me", 0.5], ["looking for", 0.55], ["suggest", 0.6], ["recommend", 0.6], ["outfit", 0.6], ["dress for", 0.6], ["wedding", 0.5], ["eid", 0.5], ["party", 0.5], ["mehndi", 0.5], ["dikhao", 0.6], ["chahiye", 0.55], ["shadi", 0.5], ["چاہیے", 0.55], ["دکھائیں", 0.6], ["دکھاؤ", 0.6], ["شادی", 0.5], ["عید", 0.5], ["آؤٹ فٹ", 0.7]] }, "greeting": { "module": null, "label": "—", "kws": [["hi", 0.95], ["hello", 0.95], ["hey", 0.95], ["salam", 0.95], ["assalam", 0.95], ["assalam o alaikum", 0.98], ["السلام علیکم", 0.98], ["سلام", 0.9], ["ہیلو", 0.95]] } }, "GARMENTS": { "lehenga": ["lehenga", "lehnga", "lengha", "لہنگا", "لہنگے"], "gharara": ["gharara", "ghrara", "غرارہ"], "sharara": ["sharara", "شرارہ"], "shalwar kameez": ["shalwar kameez", "shalwar", "salwar", "kameez", "قمیض", "شلوار"], "saree": ["saree", "sari", "ساڑھی"], "gown": ["gown", "گاؤن"], "kurta": ["kurta", "kurti", "کرتا", "کرتی"], "dupatta": ["dupatta", "duppata", "dopatta", "dupata", "دوپٹہ", "دوپٹے"], "bridal wear": ["bridal wear", "bridal", "dulhan", "دلہن"], "frock": ["frock", "فراک"], "maxi": ["maxi", "میکسی"], "abaya": ["abaya", "عبایا"], "peplum": ["peplum"] }, "COLORS": { "red": ["red", "laal", "lal", "سرخ", "لال"], "blue": ["blue", "neela", "نیلا", "نیلی"], "green": ["green", "hara", "سبز", "ہرا"], "black": ["black", "kala", "کالا", "کالی"], "white": ["white", "safed", "سفید"], "pink": ["pink", "gulabi", "گلابی"], "gold": ["gold", "golden", "sunehri", "سنہری"], "maroon": ["maroon", "میرون"], "yellow": ["yellow", "peela", "پیلا", "پیلی"], "purple": ["purple", "jamni", "جامنی"], "orange": ["orange", "نارنجی"], "silver": ["silver", "chandi", "چاندی"], "navy": ["navy"], "peach": ["peach"], "turquoise": ["turquoise", "firozi", "فیروزی"] }, "FABRICS": { "lawn": ["lawn", "لان"], "chiffon": ["chiffon", "شیفون"], "silk": ["silk", "resham", "ریشم"], "organza": ["organza", "آرگنزا"], "cotton": ["cotton", "کاٹن"], "velvet": ["velvet", "مخمل"], "net": ["net"], "georgette": ["georgette", "جارجٹ"], "linen": ["linen", "لنن"], "chikankari": ["chikankari", "چکن کاری"] }, "BRANDS": ["khaadi", "sana safinaz", "zara shahjahan", "bonanza", "sapphire", "edenrobe", "gul ahmed", "maria b", "nishat", "alkaram"], "UR_NAMES": { "lehenga": "لہنگا", "gharara": "غرارہ", "sharara": "شرارہ", "shalwar kameez": "شلوار قمیض", "saree": "ساڑھی", "gown": "گاؤن", "kurta": "کرتا", "dupatta": "دوپٹہ", "bridal wear": "دلہن کا جوڑا", "frock": "فراک", "maxi": "میکسی", "abaya": "عبایا", "peplum": "پیپلم", "red": "سرخ", "blue": "نیلا", "green": "سبز", "black": "کالا", "white": "سفید", "pink": "گلابی", "gold": "سنہری", "maroon": "میرون", "yellow": "پیلا", "purple": "جامنی", "orange": "نارنجی", "silver": "چاندی", "navy": "نیوی", "peach": "پیچ", "turquoise": "فیروزی", "lawn": "لان", "chiffon": "شیفون", "silk": "ریشم", "organza": "آرگنزا", "cotton": "کاٹن", "velvet": "مخمل", "net": "نیٹ", "georgette": "جارجٹ", "linen": "لنن", "chikankari": "چکن کاری" }, "REPLIES": { "greeting": { "en": "Hi, I'm Glam Bot! Ask me about outfits, sketches, tailors, hijab styling, or your budget.", "roman": "Assalam o alaikum! Main Glam Bot hoon — outfits, sketch, darzi, hijab ya budget ke baare mein poochiye.", "ur": "السلام علیکم! میں گلیم بوٹ ہوں — آؤٹ فٹ، اسکیچ، درزی، حجاب یا بجٹ کے بارے میں پوچھیں۔" }, "clarify": { "en": "Just to be sure — would you like to try something on, get a sketch, find a tailor, or set a budget?", "roman": "Zara wazahat kar dein — try-on, sketch, darzi ya budget mein se kya chahiye?", "ur": "ذرا وضاحت کر دیں — ٹرائی آن، اسکیچ، درزی یا بجٹ میں سے کیا چاہیے؟" }, "try_on": { "en": "Routing to virtual try-on{d}. Upload or take a full-body photo to continue.", "roman": "Virtual try-on kholta hoon{d}. Full-body photo upload ya capture kijiye.", "ur": "ورچوئل ٹرائی آن کھول رہی ہوں{d}۔ پوری باڈی کی تصویر لیں یا اپ لوڈ کریں۔" }, "sketch": { "en": "Turning that into a tailor-ready sketch prompt{d}.", "roman": "Aap ki baat ko tailor-ready sketch prompt mein badal raha hoon{d}.", "ur": "آپ کی بات کو درزی کے لیے اسکیچ میں بدل رہی ہوں{d}۔" }, "hijab": { "en": "Pulling hijab draping styles that suit your face shape, skin tone and the occasion.", "roman": "Aap ke chehre, rang aur mauqe ke mutabiq hijab draping styles la raha hoon.", "ur": "آپ کے چہرے، رنگ اور موقع کے مطابق حجاب ڈریپنگ اسٹائلز لا رہی ہوں۔" }, "vendor": { "en": "Searching nearby tailors, ranked by distance and trust score.", "roman": "Qareeb ke darzi dhoond raha hoon — doori aur trust score ke hisaab se.", "ur": "قریبی درزی تلاش کر رہی ہوں — فاصلے اور ٹرسٹ اسکور کے مطابق۔" }, "budget_with": { "en": "Got it — building a spend plan around PKR {b:,} across garment, stitching, accessories and shoes.", "roman": "Theek hai — PKR {b:,} ka plan garment, stitching, accessories aur shoes mein banata hoon.", "ur": "ٹھیک ہے — PKR {b:,} کا پلان کپڑے، سلائی، ایکسیسریز اور جوتوں میں بنا رہی ہوں۔" }, "budget_ask": { "en": "Sure — what's your total budget in PKR?", "roman": "Zaroor — aap ka kul budget PKR mein kitna hai?", "ur": "ضرور — آپ کا کل بجٹ روپوں میں کتنا ہے؟" }, "skin_tone": { "en": "Let's find your tone — take a face photo in daylight and I'll build your colour palette.", "roman": "Chaliye aap ka skin tone dekhte hain — din ki roshni mein chehre ki photo lein.", "ur": "آپ کا اسکن ٹون دیکھتے ہیں — دن کی روشنی میں چہرے کی تصویر لیں۔" }, "body": { "en": "Opening body analysis — enter your height or take a full-body photo for measurements.", "roman": "Body analysis khol raha hoon — apna qad likhein ya full-body photo lein.", "ur": "باڈی اینالیسس کھول رہی ہوں — اپنا قد لکھیں یا پوری باڈی کی تصویر لیں۔" }, "mood": { "en": "Tell me your mood, occasion and season and I'll curate a complete look.", "roman": "Apna mood, mauqa aur season batayein, main poora look bana deta hoon.", "ur": "اپنا موڈ، موقع اور موسم بتائیں، میں مکمل لُک تیار کر دوں گی۔" }, "style_dna": { "en": "Starting your 5-question Style DNA quiz.", "roman": "Aap ka 5 sawalon ka Style DNA quiz shuru karta hoon.", "ur": "آپ کا 5 سوالوں کا اسٹائل ڈی این اے کوئز شروع کر رہی ہوں۔" }, "brand": { "en": "Opening the verified storefront{b}.", "roman": "Verified storefront khol raha hoon{b}.", "ur": "تصدیق شدہ اسٹور فرنٹ کھول رہی ہوں{b}۔" }, "outfit_search": { "en": "Here are curated looks{d} matching your request.", "roman": "Ye rahe aap ki request ke mutabiq curated looks{d}.", "ur": "یہ رہے آپ کی درخواست کے مطابق منتخب لُکس{d}۔" }, "image_query": { "en": "Got your photo — sending it to virtual try-on{d}.", "roman": "Photo mil gayi — virtual try-on mein bhej raha hoon{d}.", "ur": "تصویر مل گئی — ورچوئل ٹرائی آن میں بھیج رہی ہوں{d}۔" } }, "FABRIC_PROMPT": { "en": "Which fabric would you like — chiffon, silk, organza, or lawn?", "roman": "Kaun sa fabric chahiye — chiffon, silk, organza ya lawn?", "ur": "آپ کو کون سا کپڑا چاہیے — شیفون، ریشم، آرگنزا یا لان؟" }, "CHIPS": { "skin": { "en": "Analyze my skin tone", "roman": "Mera skin tone dekhein", "ur": "میرا اسکن ٹون دیکھیں", "text": "analyze my skin tone" }, "tailor": { "en": "Find local tailors", "roman": "Qareebi darzi dhoondein", "ur": "قریبی درزی تلاش کریں", "text": "find local tailors" }, "tryon": { "en": "Try something on", "roman": "Try-on karein", "ur": "ٹرائی آن کریں", "text": "try on a lehenga" }, "budget": { "en": "Plan my budget", "roman": "Budget banayein", "ur": "بجٹ بنائیں", "text": "plan my budget" }, "sketch": { "en": "Design a dress", "roman": "Dress design karein", "ur": "ڈریس ڈیزائن کریں", "text": "sketch my dream outfit" }, "hijab": { "en": "Hijab styles", "roman": "Hijab styles", "ur": "حجاب اسٹائلز", "text": "hijab draping styles" }, "mood": { "en": "Mood-based look", "roman": "Mood ke mutabiq look", "ur": "موڈ کے مطابق لُک", "text": "mood based outfit" }, "brands": { "en": "Browse brands", "roman": "Brands dekhein", "ur": "برانڈز دیکھیں", "text": "show Khaadi storefront" }, "blue": { "en": "Same in blue", "roman": "Wohi blue mein", "ur": "وہی نیلے میں", "text": "show me the same in blue" }, "quiz": { "en": "Style DNA quiz", "roman": "Style DNA quiz", "ur": "اسٹائل کوئز", "text": "style dna quiz" } }, "CHIPS_BY_INTENT": { "null": ["skin", "tailor", "tryon", "budget"], "greeting": ["skin", "tailor", "tryon", "budget"], "clarify": ["tryon", "sketch", "tailor", "budget"], "outfit_search": ["blue", "tryon", "tailor", "budget"], "try_on": ["blue", "skin", "tailor", "budget"], "sketch": ["blue", "tailor", "budget", "tryon"], "hijab": ["skin", "tryon", "brands", "tailor"], "vendor": ["sketch", "budget", "tryon", "mood"], "budget": ["tailor", "brands", "mood", "tryon"], "skin_tone": ["mood", "brands", "tryon", "quiz"], "body": ["tryon", "skin", "tailor", "budget"], "mood": ["skin", "tailor", "budget", "tryon"], "style_dna": ["mood", "skin", "brands", "tryon"], "brand": ["tryon", "budget", "hijab", "tailor"] }, "CONSENT": { "voice": { "en": "To understand your Urdu or English request, FitCheck sends your voice recording (up to 30 seconds) to our server for transcription. The recording is deleted as soon as it is converted to text and is never saved. You can withdraw this consent at any time in Profile > Privacy.", "ur": "آپ کی اردو یا انگلش درخواست سمجھنے کے لیے فٹ چیک آپ کی آواز (زیادہ سے زیادہ 30 سیکنڈ) ٹرانسکرپشن کے لیے سرور کو بھیجتا ہے۔ ٹیکسٹ بنتے ہی ریکارڈنگ حذف ہو جاتی ہے اور محفوظ نہیں کی جاتی۔ آپ کسی بھی وقت پروفائل > پرائیویسی میں رضامندی واپس لے سکتی ہیں۔" }, "image": { "en": "To style your photo, FitCheck sends it securely to our server for analysis. It is processed temporarily and deleted when your session ends unless you choose to save it. Saved photos are encrypted. You can withdraw consent or delete saved media in Profile > Privacy.", "ur": "آپ کی تصویر کو اسٹائل کرنے کے لیے فٹ چیک اسے محفوظ طریقے سے سرور کو بھیجتا ہے۔ تصویر عارضی طور پر پروسیس ہوتی ہے اور سیشن ختم ہوتے ہی حذف ہو جاتی ہے، جب تک آپ اسے محفوظ نہ کریں۔ محفوظ تصاویر انکرپٹ ہوتی ہیں۔ پروفائل > پرائیویسی میں رضامندی واپس لی جا سکتی ہے۔" } }, "ROMAN_HINTS": ["aap", "bajet", "banao", "chahie", "chahiye", "darzi", "dikha", "dikhao", "hai", "hain", "isi", "ka", "kahan", "kaise", "kapray", "kapre", "karo", "ke", "khaka", "ki", "kijiye", "ko", "kya", "liye", "main", "mein", "mera", "meri", "mujhe", "naksha", "paisay", "par", "pe", "pehen", "pehn", "rang", "rupay", "sasta", "shadi", "wahi", "wala", "wali", "wohi"], "FOLLOWUP": "\\b(same|that one|it too|also|isi|wohi|wahi|us mein|us me)\\b|وہی|اسی", "THRESHOLD": 0.7, "MAX_CHARS": 500, "MAX_VOICE": 30 };
      const SHELL = '<div class="fc-m4"><div class="appbar">      <button class="circle-btn" data-r="btn-history" title="Chat history">☰</button>      <div class="brand"><b><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#55554F" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7a2 2 0 1 0-2-2"/><path d="M12 7v2l9 6a1.3 1.3 0 0 1-.7 2.4H3.7A1.3 1.3 0 0 1 3 15l9-6"/></svg>Glam Bot</b><small>AI FASHION STYLIST</small></div>      <div class="seg" data-r="seg-lang"><button data-v="en" class="on">EN</button><button data-v="ur">اردو</button></div>    </div>    <div class="chat" data-r="chat" aria-live="polite"></div>    <div class="chips" data-r="chips"></div>    <div class="pending" data-r="pending" style="display:none"></div>    <div class="counter" data-r="counter"></div>    <div class="compose" data-r="compose">      <button class="icon-btn" data-r="btn-plus" title="Attach photo" aria-label="Attach photo">＋</button>      <input data-r="input" type="text" autocomplete="off" />      <button class="icon-btn" data-r="btn-mic" title="Voice" aria-label="Voice input">🎙</button>      <button class="send-btn" data-r="btn-send" aria-label="Send">➤</button>    </div><div data-r="layer"></div></div>';
            function mountImpl(container, host) {
        host = host || {};
        container.innerHTML = SHELL;
        const root = container.querySelector('.fc-m4');
        const D = GB_DATA; const $ = (id) => root.querySelector('[data-r="' + id + '"]');
        const esc = (s) => { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; };

        // ============================================================ storage (localStorage → memory fallback)
        const mem = {};
        const store = {
          get(k) { try { const v = localStorage.getItem(k); if (v !== null) return JSON.parse(v); } catch (e) { } return k in mem ? JSON.parse(mem[k]) : null; },
          set(k, v) { const s = JSON.stringify(v); mem[k] = s; try { localStorage.setItem(k, s); } catch (e) { } },
          del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { } },
        };

        // ============================================================ UI strings (EN / UR)
        const UI = {
          en: {
            ph: 'Describe your dream look…', hist: 'Conversations', newChat: '+ New chat', delAll: 'Delete all history', attach: 'Attach a photo', camera: 'Take a photo', gallery: 'Choose from gallery',
            allow: 'Allow', notNow: 'Not now', consentV: 'Voice consent', consentI: 'Photo consent', listening: 'Listening… tap 🎙 to stop', you: 'You', bot: 'FitCheck AI',
            open: 'Open', photoNote: 'Photo attached — add a note (e.g. “in black with light embroidery”) or just send.', noVoice: 'Voice recognition is not supported in this browser — production uses Whisper on the backend.',
            cancel: 'Cancel', capture: 'Capture', photo: 'Photo (not saved)', limit: 'Message limit is 500 characters.', del: 'Delete', withdrawn: 'Consent withdrawn — processing stopped.'
          },
          ur: {
            ph: 'اپنا خواب کا لُک بیان کریں…', hist: 'گفتگو', newChat: '+ نئی گفتگو', delAll: 'تمام ہسٹری حذف کریں', attach: 'تصویر شامل کریں', camera: 'تصویر کھینچیں', gallery: 'گیلری سے چنیں',
            allow: 'اجازت دیں', notNow: 'ابھی نہیں', consentV: 'آواز کی رضامندی', consentI: 'تصویر کی رضامندی', listening: 'سن رہی ہوں… رکنے کے لیے 🎙 دبائیں', you: 'آپ', bot: 'فٹ چیک اے آئی',
            open: 'کھولیں', photoNote: 'تصویر شامل ہو گئی — نوٹ لکھیں یا بس بھیج دیں۔', noVoice: 'اس براؤزر میں وائس سپورٹ نہیں — پروڈکشن میں Whisper استعمال ہوتا ہے۔',
            cancel: 'منسوخ', capture: 'کھینچیں', photo: 'تصویر (محفوظ نہیں)', limit: 'پیغام کی حد 500 حروف ہے۔', del: 'حذف', withdrawn: 'رضامندی واپس لے لی گئی۔'
          },
        };
        const ROUTE_ICON = { virtual_tryon: '👗', dress_sketch: '✏️', hijab_styling: '🧕', tailor_discovery: '🧵', budget_optimizer: '💰', recommendation: '✨', skin_tone: '🎨', mood_outfit: '😊', style_dna: '🧬', body_measurement: '📏', brand_storefront: '🏬' };

        // ============================================================ NLU — mirrors chat_common.py (data generated from it)
        const URDU_RE = /[\u0600-\u06FF\u0750-\u077F]/;
        const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const kwRe = (kw) => new RegExp('(?<![a-z])' + escRe(kw).replace(/\s+/g, '\\s+') + 's?(?![a-z])');
        const matchKw = (kw, lower) => URDU_RE.test(kw) ? lower.includes(kw) : kwRe(kw).test(lower);
        const FOLLOW = new RegExp(D.FOLLOWUP, 'i');

        function detectLanguage(t) {
          const script = (t.match(/[\u0600-\u06FF\u0750-\u077F]/g) || []).length;
          const latin = t.match(/[A-Za-z']+/g) || [];
          if (script && latin.length) return 'mixed';
          if (script) return 'ur';
          if (latin.some((w) => D.ROMAN_HINTS.includes(w.toLowerCase()))) return 'roman_ur';
          return 'en';
        }
        const replyLang = (l) => (l === 'ur' || l === 'mixed') ? 'ur' : (l === 'roman_ur' ? 'roman' : 'en');

        function canonFind(table, lower) {
          let best = null, bi = 1e9;
          for (const [canon, variants] of Object.entries(table)) for (const v of variants) {
            let i = -1;
            if (URDU_RE.test(v)) i = lower.indexOf(v); else { const m = kwRe(v).exec(lower); i = m ? m.index : -1; }
            if (i >= 0 && i < bi) { best = canon; bi = i; }
          }
          return best;
        }
        function extractEntities(text) {
          const lower = text.toLowerCase();
          const digits = text.replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x06F0).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660);
          const bm = digits.match(/(\d{1,3}(?:,\d{3})+|\d{3,6})/);
          return {
            garment: canonFind(D.GARMENTS, lower), color: canonFind(D.COLORS, lower), fabric: canonFind(D.FABRICS, lower),
            brand: D.BRANDS.find((b) => matchKw(b, lower)) || null, budget: bm ? parseInt(bm[1].replace(/,/g, ''), 10) : null
          };
        }
        // tiny edit-distance for the simulated LLM's typo tolerance ("lehnga", "tailer")
        function lev(a, b) {
          const m = a.length, n = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]); for (let j = 1; j <= n; j++) d[0][j] = j;
          for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n];
        }

        function scoreIntent(text, ent, ctx, fuzzy) {
          const lower = text.toLowerCase();
          const tokens = lower.match(/[a-z']+/g) || [];
          const scores = {};
          for (const [key, spec] of Object.entries(D.INTENTS)) {
            let miss = 1;
            for (const [kw, w] of spec.kws) {
              if (matchKw(kw, lower)) miss *= (1 - w);
              else if (fuzzy && !URDU_RE.test(kw) && !kw.includes(' ') && kw.length >= 5 && tokens.some((t) => Math.abs(t.length - kw.length) <= 1 && lev(t, kw) === 1)) miss *= (1 - w * 0.9);
            }
            if (miss < 1) scores[key] = 1 - miss;
          }
          if (scores.greeting && Object.keys(scores).length > 1) delete scores.greeting;
          const hasEnt = ent.garment || ent.color || ent.fabric;
          if (scores.outfit_search && hasEnt) scores.outfit_search = Math.min(.99, scores.outfit_search + .25);
          for (const k of ['try_on', 'sketch']) if (scores[k] && ent.garment) scores[k] = Math.min(.99, scores[k] + .1);
          const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
          if (ranked.length) {
            let conf = ranked[0][1]; const runner = ranked[1];
            if (runner && runner[1] >= conf - .15) conf -= .10;
            return { key: ranked[0][0], conf: Math.round(Math.min(conf, .99) * 100) / 100, reason: 'keywords' };
          }
          if (ctx.lastIntent && FOLLOW.test(lower)) return { key: ctx.lastIntent, conf: .90, reason: 'session_context' };
          if (ctx.lastIntent && (ent.fabric || ent.color) && text.trim().split(/\s+/).length <= 4) return { key: ctx.lastIntent, conf: .85, reason: 'session_context' };
          if (hasEnt) return { key: 'outfit_search', conf: .72, reason: 'entities' };
          return { key: null, conf: 0, reason: 'no_match' };
        }
        function fmtDetails(g, c, f, lang) {
          if (lang === 'ur') { [g, c, f] = [g, c, f].map((x) => x ? (D.UR_NAMES[x] || x) : x); }
          if (lang === 'en') return (g ? ' for a ' + g : '') + (c ? ' in ' + c : '') + (f ? ' (' + f + ')' : '');
          return (g ? ' ' + g : '') + (c ? ' ' + c : '') + (f ? ' ' + f : '');
        }
        function buildReply(intent, ent, lang, fabricKnown) {
          const d = fmtDetails(ent.garment, ent.color, ent.fabric, lang);
          let r;
          if (intent === 'budget') r = D.REPLIES[ent.budget ? 'budget_with' : 'budget_ask'][lang].replace('{b:,}', (ent.budget || 0).toLocaleString('en-US'));
          else if (intent === 'brand') r = D.REPLIES.brand[lang].replace('{b}', ent.brand ? ' — ' + ent.brand.replace(/\b\w/g, (c) => c.toUpperCase()) : '');
          else r = (D.REPLIES[intent] || D.REPLIES.clarify)[lang].replace('{d}', d);
          if (['sketch', 'outfit_search', 'try_on'].includes(intent) && ent.garment && !ent.fabric && !fabricKnown) r += ' ' + D.FABRIC_PROMPT[lang];
          return r;
        }
        const quickActions = (intent, lang) => (D.CHIPS_BY_INTENT[intent] || D.CHIPS_BY_INTENT.null).slice(0, 4).map((k) => ({ label: D.CHIPS[k][lang], text: D.CHIPS[k].text }));

        let ctx = { lastIntent: null, lastGarment: null, lastColor: null, lastFabric: null };
        function route(text, engine) {
          const lang = detectLanguage(text), lk = replyLang(lang), fuzzy = engine === 'llm';
          const ent = extractEntities(text);
          const sc = scoreIntent(text, ent, ctx, fuzzy);
          const engName = fuzzy ? 'LLM-powered (simulated)' : 'Rule-based';
          if (!sc.key || sc.conf < D.THRESHOLD) {
            return { reply: D.REPLIES.clarify[lk], intent: 'clarify', module: null, label: '—', conf: sc.conf, lang, lk, ent, chips: quickActions('clarify', lk), clarify: true, engine: engName, reason: sc.reason };
          }
          const resumed = sc.reason === 'session_context';
          if (resumed || FOLLOW.test(text.toLowerCase())) ent.garment = ent.garment || ctx.lastGarment;
          if (resumed) ent.color = ent.color || ctx.lastColor;
          const fabricKnown = !!(ent.fabric || ctx.lastFabric);
          ent.fabric = ent.fabric || ctx.lastFabric;
          ctx.lastIntent = sc.key; if (ent.garment) ctx.lastGarment = ent.garment; if (ent.color) ctx.lastColor = ent.color; if (ent.fabric) ctx.lastFabric = ent.fabric;
          const spec = D.INTENTS[sc.key];
          let reply = buildReply(sc.key, ent, lk, fabricKnown);
          if (fuzzy && sc.key !== 'greeting') reply = ({ en: 'Of course — ', roman: 'Bilkul — ', ur: 'جی بالکل — ' })[lk] + reply;
          return { reply, intent: sc.key, module: spec.module, label: spec.label, conf: sc.conf, lang, lk, ent, chips: quickActions(sc.key, lk), clarify: false, engine: engName, reason: sc.reason };
        }
        function routeImage(text, engine) {
          const lang = text ? detectLanguage(text) : 'en', lk = replyLang(lang);
          const ent = extractEntities(text || ''); ent.garment = ent.garment || ctx.lastGarment;
          ctx.lastIntent = 'try_on';['garment', 'color', 'fabric'].forEach((k) => { if (ent[k]) ctx['last' + k[0].toUpperCase() + k.slice(1)] = ent[k]; });
          return { reply: buildReply('image_query', ent, lk, true), intent: 'image_query', module: 'virtual_tryon', label: D.INTENTS.try_on.label, conf: .95, lang, lk, ent, chips: quickActions('try_on', lk), clarify: false, engine: engine === 'llm' ? 'LLM-powered (simulated)' : 'Rule-based', reason: 'image' };
        }

        // ============================================================ state
        const engine = host.engine === 'llm' ? 'llm' : 'rule', userId = host.userId || 'anonymous'; let uiLang = host.language === 'ur' ? 'ur' : 'en'; const imgCache = {};   // photos live in memory only (SEC-1)
        let threads = [], activeId = null, busy = false, pendingImg = null, consent = { voice: false, image: false };
        const t = (k) => UI[uiLang][k];
        const clock = (ts) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        const isUrdu = (s) => URDU_RE.test(s);
        const uid = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

        // ============================================================ persistence per user
        // ============================================================ persistence per user
        // ============================================================ persistence per user
        const API_BASE = 'http://127.0.0.1:8000/api/chat';

        const kConsent = () => 'fc.m4:consent:' + userId;

        const saveConsent = () => store.set(kConsent(), consent);
        async function apiFetch(path, options = {}) {
          const response = await fetch(`${API_BASE}${path}`, options);

          if (!response.ok) {
            const body = await response.text();
            throw new Error(`Server error ${response.status}: ${body}`);
          }

          return response.json();
        }
        async function createBackendThread() {
          const fd = new FormData();
          fd.append('user_id', userId);

          return apiFetch('/threads', {
            method: 'POST',
            body: fd
          });
        }
        // ============================================================ rendering
        function applyLang() {
          const rtl = uiLang === 'ur';
          ['chat', 'chips', 'compose'].forEach((id) => $(id).setAttribute('dir', rtl ? 'rtl' : 'ltr'));
          $('input').placeholder = t('ph'); $('input').classList.toggle('urdu', rtl);
          $('input').dir = 'auto';
        }
        function bubbleHTML(m) {
          const urdu = isUrdu(m.text || '');
          let inner = '';
          if (m.hasImage) inner += `<span class="photo-note">📷 ${esc(t('photo'))}</span>` + (m.imgSrc ? `<img class="thumb" src="${m.imgSrc}" alt="">` : '') + (m.text && !m.imageOnly ? '<br>' : '');
          if (!m.imageOnly) inner += (m.mode === 'voice' ? '🎙 ' : '') + esc(m.text);
          let extra = '';
          if (m.role === 'bot' && m.module) extra += `<div class="route-card" data-mod="${m.module}"><div class="ic">${ROUTE_ICON[m.module] || '✦'}</div><div class="t">${esc(m.label)}</div><div class="go">${esc(t('open'))} →</div></div>`;
          return `<div class="bubble ${urdu ? 'urdu' : ''}" dir="auto">${inner}${extra}</div>`;
        }
        let editingMessage = null;
        function addRow(m, scroll = true) {
          const row = document.createElement('div');
          row.className = 'row ' + m.role;
          row.dataset.id = m.id;

          row.innerHTML = bubbleHTML(m);

          // Add Copy and Edit actions only to user messages
          if (m.role === 'user') {
            const actions = document.createElement('div');
            actions.className = 'prompt-actions';

            
            actions.innerHTML = `
              <button type="button" class="prompt-copy"
                      data-tooltip="Copy" aria-label="Copy prompt">
                <span>▢</span>
              </button>
              <button type="button" class="prompt-edit"
                      data-tooltip="Edit" aria-label="Edit prompt">
                <span>✎</span>
              </button>
            `;


            // Copy the original user prompt
            actions.querySelector('.prompt-copy').addEventListener('click', async () => {
              try {
                await navigator.clipboard.writeText(m.text || '');
                toast('Prompt copied!');
              } catch (error) {
                console.error(error);
                toast('Could not copy prompt.');
              }
            });

            // Put the original prompt back into the composer
            actions.querySelector('.prompt-edit').addEventListener('click', () => {
              const input = root.querySelector('[data-r="input"]');

              editingMessage = {
                id: m.id,
                text: m.text,
                threadId: activeId
              };

              if (input) {
                input.value = m.text || '';
                input.focus();
                input.dispatchEvent(new Event('input', { bubbles: true }));
                toast('Edit your message and press Send.');
              } else {
                console.error('Composer input not found');
              }
            });

            row.appendChild(actions);
          }

          row.querySelectorAll('.route-card').forEach((c) => {
            c.addEventListener('click', () => navigate(m));
          });

          $('chat').appendChild(row);

          if (scroll) {
            $('chat').scrollTop = $('chat').scrollHeight;
          }
        }

        function navigate(m) {
          const payload = { intent: m.intent, entities: m.entities || {}, text: m.userText || '', image: imgCache[m.id] || null };
          if (host.onNavigate) host.onNavigate(m.module, payload); else toast('Hand-off to ' + m.label + ' (host app not connected)');
        }
        function renderChips(chips) {
          $('chips').innerHTML = (chips || []).slice(0, 4).map((c) => `<button class="chip ${uiLang === 'ur' || isUrdu(c.label) ? 'urdu' : ''}" data-t="${esc(c.text)}">✦ ${esc(c.label)}</button>`).join('');
          $('chips').querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => send(b.dataset.t)));
        }
        function showTyping() { const r = document.createElement('div'); r.className = 'row bot'; r.dataset.r = 'typing'; r.innerHTML = '<div class="bubble"><span class="typing"><i></i><i></i><i></i></span></div>'; $('chat').appendChild(r); $('chat').scrollTop = 1e6; }
        const hideTyping = () => { const x = $('typing'); if (x) x.remove(); };
        let toastTimer; function toast(msg) { const old = root.querySelector('.toast'); if (old) old.remove(); const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; root.appendChild(el); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 2600); }


        // ============================================================ threads
        async function openThread(id, animate) {
          activeId = id;
          ctx = {
            lastIntent: null,
            lastGarment: null,
            lastColor: null,
            lastFabric: null
          };

          $('chat').innerHTML = '';

          try {
            const msgs = await apiFetch(
              `/history/${encodeURIComponent(userId)}/${encodeURIComponent(id)}`
            );

            if (!msgs.length) {
              $('chat').innerHTML = '';
              renderChips(quickActions(null, uiLang === 'ur' ? 'ur' : 'en'));
              return;
            }

            const displayMsgs = msgs.map((m) => ({
              id: m.id,
              role: m.role,
              text: m.content,
              intent: m.intent,
              module: m.module,
              label: ({
                virtual_tryon: 'Module 3 (Virtual Try-On)',
                recommendation: 'Module 5 (Recommendation Engine)',
                budget_optimizer: 'Module 5 (Budget Optimizer)',
                dress_sketch: 'Module 6 (Dress Sketch Generator)',
                hijab_styling: 'Module 7 (Hijab Styling)',
                tailor_discovery: 'Module 8 (Tailor Discovery)'
              })[m.module] || 'Glam Bot',
              engine: m.engine,
              ts: Date.parse(m.created_at),
              chips: m.role === 'bot'
                ? quickActions(m.intent, uiLang === 'ur' ? 'ur' : 'en')
                : []
            }));

            displayMsgs.forEach((m) => addRow(m, false));

            $('chat').scrollTop = 1e6;

            const last = displayMsgs[displayMsgs.length - 1];

            renderChips(
              last && last.chips
                ? last.chips
                : quickActions(null, uiLang === 'ur' ? 'ur' : 'en')
            );
          } catch (error) {
            console.error('Could not load chat history:', error);
            toast('Could not load chat history. Please check your backend.');
          }
        }

        async function newThread() {
          try {
            const th = await createBackendThread();

            const thread = {
              id: th.id,
              title: th.title || 'New Chat',
              createdAt: Date.now(),
              updatedAt: Date.now()
            };

            threads.unshift(thread);
            activeId = thread.id;

            await openThread(thread.id, true);

            if (typeof renderHistory === 'function') {
              renderHistory();
            }

          } catch (error) {
            console.error('Could not create chat thread:', error);
            toast('Could not create a new chat. Please check your backend.');
          }
        }

        
        function showHistory() {
          const sorted = threads.slice().sort(
            (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
          );

          const layer = $('layer');

          layer.innerHTML = `
            <div class="scrim open" data-r="h-scrim"></div>

            <div class="side open ${uiLang === 'ur' ? 'rtl' : ''}">
              <div class="hd">
                <h3>${esc(t('hist'))}</h3>
                <button class="circle-btn" data-r="h-close">✕</button>
              </div>

              <div style="padding:0 16px 12px">
                <button class="btn primary" data-r="h-new">
                  ${esc(t('newChat'))}
                </button>
              </div>

              <div class="threads">
                ${sorted.length ? sorted.map(th => `
                  <div class="thread ${th.id === activeId ? 'active' : ''}"
                      data-id="${esc(th.id)}">
                    <div class="tt">
                      <b>${esc(th.title)}</b>
                      <small>${new Date(th.updatedAt).toLocaleString()}</small>
                    </div>
                    <button class="del" data-del="${esc(th.id)}">🗑</button>
                  </div>
                `).join('') : '<p style="padding:16px">No conversations yet.</p>'}
              </div>
            </div>
          `;

          const closeHistory = () => {
            layer.innerHTML = '';
            layer.onclick = null;
          };

          layer.onclick = async (e) => {
            if (e.target.closest('[data-r="h-close"]') ||
                e.target.closest('[data-r="h-scrim"]')) {
              closeHistory();
              return;
            }

            if (e.target.closest('[data-r="h-new"]')) {
              closeHistory();
              await newThread();
              return;
            }

            const delButton = e.target.closest('[data-del]');

            if (delButton) {
              e.stopPropagation();
              const id = delButton.dataset.del;

              if (!confirm('Delete this conversation and all its messages?')) return;

              try {
                await apiFetch(
                  `/threads/${encodeURIComponent(userId)}/${encodeURIComponent(id)}`,
                  { method: 'DELETE' }
                );

                threads = threads.filter(th => th.id !== id);

                if (id === activeId) {
                  if (threads.length) {
                    await openThread(threads[0].id);
                  } else {
                    closeHistory();
                    await newThread();
                    return;
                  }
                }

                showHistory();
                toast('Conversation deleted successfully.');
              } catch (error) {
                console.error(error);
                toast('Could not delete conversation.');
              }
              return;
            }

            const thread = e.target.closest('.thread');

            if (thread) {
              const id = thread.dataset.id;
              closeHistory();
              await openThread(id);
            }
          };
        }


        // ============================================================ send pipeline
        async function send(textOverride, opts) {
          if (busy) return;

          const text = (
            textOverride !== undefined ? textOverride : $('input').value
          ).trim();

          const img = pendingImg;

          if (!text && !img) return;

          if (text.length > D.MAX_CHARS) {
            toast(t('limit'));
            return;
          }

          // Image-only messages cannot be analysed by the backend yet.
          if (img && !text) {
            toast('Photo preview is available, but image analysis is not connected yet. Please add a text message.');
            return;
          }

          busy = true;
          $('btn-send').disabled = true;

          $('input').value = '';
          pendingImg = null;
          renderPending();
          updateCounter();

          const tid = activeId;
          const isEditing = editingMessage !== null;
          const editTarget = editingMessage;

          const um = {
            id: uid(),
            role: 'user',
            text: text,
            ts: Date.now(),
            hasImage: !!img,
            imageOnly: false,
            imgSrc: img || null,
            mode: opts && opts.voice ? 'voice' : 'text'
          };

          if (!isEditing) {
            addRow(um);
          }
          if (img) {
            toast('Your photo is shown as a preview; it is not sent for image analysis.');
          }

          showTyping();

          try {
            const fd = new FormData();
            fd.append('text', text);
            fd.append('thread_id', tid);
            fd.append('variant', engine);
            fd.append('user_id', userId);

            let result;

            if (isEditing) {
              fd.append('message_id', editTarget.id);
              fd.append('new_text', text);
              fd.append('thread_id', tid);
              fd.append('user_id', userId);

              result = await apiFetch('/edit', {
                method: 'POST',
                body: fd
              });

              editingMessage = null;
            } else {
              fd.append('text', text);
              fd.append('variant', engine);

              result = await apiFetch('/message', {
                method: 'POST',
                body: fd
              });
            }

            hideTyping();

            const spec = D.INTENTS[result.intent] || {};
            const chips = quickActions(
              result.intent,
              uiLang === 'ur' ? 'ur' : 'en'
            );

            const bm = {
              id: uid(),
              role: 'bot',
              text: result.reply,
              intent: result.intent,
              module: result.routed_module,
              label: spec.label || result.routed_module || 'Glam Bot',
              ts: Date.now(),
              chips: chips,
              engine: result.engine,
              userText: text
            };

            if (isEditing) {
              await openThread(tid);
            } else {
              await openThread(tid);
            }

            renderChips(chips);

            if (host.onRouted) {
              host.onRouted({
                intent: result.intent,
                module: result.routed_module,
                confidence: null,
                language: uiLang,
                entities: [],
                clarify: result.intent === 'clarify'
              });
            }

          } catch (error) {
            hideTyping();
            console.error('Message sending failed:', error);
            toast('Could not send your message. Please check that the backend is running.');
          } finally {
            busy = false;
            $('btn-send').disabled = false;
            $('input').focus();
          }
        }


        $('btn-send').addEventListener('click', () => send());
        $('input').addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
        function updateCounter() { const n = $('input').value.length; $('counter').textContent = n > 380 ? n + ' / ' + D.MAX_CHARS : ''; $('counter').classList.toggle('warn', n > D.MAX_CHARS); }
        $('input').addEventListener('input', updateCounter);

        // ============================================================ consent (FE-1.6)
        function askConsent(scope) {
          return new Promise(async (resolve) => {
            if (host.consent && host.consent.has && await host.consent.has(scope)) return resolve(true);
            if (host.consent && host.consent.request) return resolve(!!(await host.consent.request(scope, D.CONSENT[scope])));
            if (consent[scope]) return resolve(true);
            const txt = D.CONSENT[scope][uiLang === 'ur' ? 'ur' : 'en'];
            $('layer').innerHTML = `<div class="overlay"><div class="sheet" dir="${uiLang === 'ur' ? 'rtl' : 'ltr'}"><h3>${esc(t(scope === 'voice' ? 'consentV' : 'consentI'))}</h3><p class="${uiLang === 'ur' ? 'urdu' : ''}">${esc(txt)}</p><button class="btn primary" data-r="c-ok">${esc(t('allow'))}</button><button class="btn ghost" data-r="c-no">${esc(t('notNow'))}</button></div></div>`;
            $('c-ok').onclick = () => { consent[scope] = true; store.set(kConsent(), consent); $('layer').innerHTML = ''; resolve(true); };
            $('c-no').onclick = () => { $('layer').innerHTML = ''; resolve(false); };
          });
        }
        // ============================================================ photo input (FE-4.7)
        function renderPending() {
          const p = $('pending');
          if (!pendingImg) { p.style.display = 'none'; p.innerHTML = ''; return; }
          p.style.display = 'flex'; p.innerHTML = `<img src="${pendingImg}" alt=""><span>${esc(t('photoNote'))}</span><button data-r="p-x">✕</button>`;
          $('p-x').onclick = () => { pendingImg = null; renderPending(); };
        }
        $('btn-plus').addEventListener('click', async () => {
          if (!(await askConsent('image'))) return;
          $('layer').innerHTML = `<div class="overlay" data-r="ov"><div class="sheet" dir="${uiLang === 'ur' ? 'rtl' : 'ltr'}"><h3>${esc(t('attach'))}</h3>
      <div class="opt" data-r="o-cam"><div class="ic">📷</div>${esc(t('camera'))}</div><div class="opt" data-r="o-file"><div class="ic">🖼</div>${esc(t('gallery'))}</div><button class="btn ghost" data-r="o-x">${esc(t('cancel'))}</button></div></div>`;
          $('o-x').onclick = () => ($('layer').innerHTML = ''); $('ov').onclick = (e) => { if (e.target.dataset.r === 'ov') $('layer').innerHTML = ''; };
          $('o-file').onclick = () => {
            $('layer').innerHTML = ''; const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/jpeg,image/png';
            f.onchange = () => { const file = f.files[0]; if (!file) return; if (file.size > 10 * 1024 * 1024) { toast('Photo must not exceed 10 MB.'); return; } const rd = new FileReader(); rd.onload = (ev) => { pendingImg = ev.target.result; renderPending(); $('input').focus(); }; rd.readAsDataURL(file); }; f.click();
          };
          $('o-cam').onclick = openCamera;
        });

        let camStream = null;

        async function openCamera() {
          $('layer').innerHTML = `<div class="overlay"><div class="sheet"><h3>${esc(t('camera'))}</h3><video data-r="cam" autoplay playsinline muted></video><p data-r="cam-err"></p><button class="btn primary" data-r="cam-ok" disabled>${esc(t('capture'))}</button><button class="btn ghost" data-r="cam-x">${esc(t('cancel'))}</button></div></div>`;
          const stop = () => { if (camStream) { camStream.getTracks().forEach((x) => x.stop()); camStream = null; } };
          $('cam-x').onclick = () => { stop(); $('layer').innerHTML = ''; };
          try { camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } }); $('cam').srcObject = camStream; $('cam-ok').disabled = false; }
          catch (e) { $('cam-err').textContent = 'Camera unavailable here (' + (e.name || 'error') + '). Open this file in its own browser tab, or choose from gallery.'; }
          $('cam-ok').onclick = () => {
            const v = $('cam'), c = document.createElement('canvas'); c.width = v.videoWidth || 480; c.height = v.videoHeight || 640; c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
            pendingImg = c.toDataURL('image/jpeg', 0.9); stop(); $('layer').innerHTML = ''; renderPending(); $('input').focus();
          };
        }

        // ============================================================ voice input (FE-4.2) — Web Speech API in the demo, Whisper in production
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null, listening = false, voiceTimer = null;

        function stopVoice() { if (rec && listening) { try { rec.stop(); } catch (e) { } } clearTimeout(voiceTimer); listening = false; $('btn-mic').classList.remove('rec'); }
        $('btn-mic').addEventListener('click', async () => {
          if (listening) { stopVoice(); return; }
          if (!(await askConsent('voice'))) return;
          if (!SR) { toast(t('noVoice')); return; }
          rec = new SR(); rec.lang = uiLang === 'ur' ? 'ur-PK' : 'en-US'; rec.interimResults = false; rec.continuous = false;
          rec.onresult = (e) => { send(e.results[0][0].transcript, { voice: true }); };
          rec.onerror = (e) => { toast('Voice: ' + e.error); }; rec.onend = () => { listening = false; $('btn-mic').classList.remove('rec'); clearTimeout(voiceTimer); };
          try { rec.start(); listening = true; $('btn-mic').classList.add('rec'); toast(t('listening')); voiceTimer = setTimeout(stopVoice, D.MAX_VOICE * 1000); } catch (e) { toast('Mic blocked in this preview.'); }
        });

        // ============================================================ controls
        $('seg-lang').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { uiLang = b.dataset.v; $('seg-lang').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); setLanguage(b.dataset.v); }));
        function setLanguage(l) { uiLang = l === 'ur' ? 'ur' : 'en'; $('seg-lang').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.v === uiLang)); applyLang(); renderChips(quickActions(ctx.lastIntent, uiLang)); if (host.onLanguageChange) host.onLanguageChange(uiLang); }
        $('btn-history').addEventListener('click', showHistory);

        async function init() {
          consent = store.get(kConsent()) || {
            voice: false,
            image: false
          };

          applyLang();

          try {
            const data = await apiFetch(
              `/threads/${encodeURIComponent(userId)}`
            );

            threads = data.map((th) => ({
              id: th.id,
              title: th.title,
              createdAt: Date.parse(th.created_at),
              updatedAt: Date.parse(th.updated_at)
            }));

            if (!threads.length) {
              await newThread();
            } else {
              threads.sort((a, b) => b.updatedAt - a.updatedAt);
              await openThread(threads[0].id);
            }

          } catch (error) {
            console.error('Could not load conversations:', error);
            toast('Cannot connect to the backend. Please check that FastAPI is running.');
          }
        }

        init();
        return {
          setLanguage, newChat: newThread, withdrawConsent: (scope) => { consent[scope] = false; store.set(kConsent(), consent); if (scope === 'voice') stopVoice(); if (scope === 'image') { pendingImg = null; renderPending(); } },
          sendText: (txt) => send(txt), destroy: () => { stopVoice(); container.innerHTML = ''; }
        };
      }

      function mount(container, host) { return mountImpl(container, host); }
      global.FitCheckModule4 = { mount, version: '1.0.0' };
    })(window);