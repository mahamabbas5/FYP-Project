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
      const GB_DATA = { "INTENTS": { "try_on": { "module": "virtual_tryon", "label": "Module 3 (Virtual Try-On)", "kws": [["try on", 0.8], ["try-on", 0.8], ["virtual try", 0.85], ["look on me", 0.8], ["show me in", 0.6], ["wear", 0.4], ["pehen kar", 0.8], ["try karo", 0.8], ["mujh par", 0.6], ["ٹرائی آن", 0.85], ["پہن کر", 0.8], ["مجھ پر", 0.6]] }, "sketch": { "module": "dress_sketch", "label": "Module 6 (Dress Sketch Generator)", "kws": [["sketch", 0.9], ["design", 0.6], ["dream outfit", 0.85], ["custom dress", 0.85], ["draw", 0.7], ["blueprint", 0.8], ["embroidery", 0.4], ["design banao", 0.85], ["naksha", 0.8], ["khaka", 0.8], ["ڈیزائن", 0.7], ["خاکہ", 0.85], ["اسکیچ", 0.9]] }, "hijab": { "module": "hijab_styling", "label": "Module 7 (Hijab & Modest Styling)", "kws": [["hijab", 0.9], ["modest", 0.8], ["draping", 0.8], ["drape", 0.7], ["scarf", 0.6], ["abaya", 0.5], ["حجاب", 0.9], ["اسکارف", 0.6], ["عبایا", 0.5], ["ڈریپ", 0.7]] }, "vendor": { "module": "tailor_discovery", "label": "Module 8 (Tailor Discovery)", "kws": [["tailor", 0.85], ["vendor", 0.8], ["boutique", 0.8], ["shop near", 0.75], ["near me", 0.6], ["stitch", 0.4], ["darzi", 0.9], ["درزی", 0.9], ["ٹیلر", 0.85], ["بوتیک", 0.8], ["قریب", 0.5]] }, "budget": { "module": "budget_optimizer", "label": "Module 5 (Budget Optimizer)", "kws": [["budget", 0.9], ["spend", 0.6], ["price range", 0.7], ["afford", 0.7], ["rupees", 0.6], ["pkr", 0.7], ["bajet", 0.9], ["paisay", 0.6], ["rupay", 0.6], ["sasta", 0.6], ["بجٹ", 0.9], ["روپے", 0.6], ["سستا", 0.6], ["قیمت", 0.5]] }, "skin_tone": { "module": "skin_tone", "label": "Module 5 (Skin Tone & Colour Palette)", "kws": [["skin tone", 0.92], ["undertone", 0.8], ["colors suit", 0.85], ["colours suit", 0.85], ["which color", 0.6], ["skin ka rang", 0.85], ["rang suit", 0.75], ["جلد کا رنگ", 0.9], ["اسکن ٹون", 0.92]] }, "body": { "module": "body_measurement", "label": "Module 2 (Body Measurements)", "kws": [["measurement", 0.85], ["body shape", 0.88], ["my size", 0.6], ["measure me", 0.88], ["naap", 0.85], ["ناپ", 0.85], ["باڈی شیپ", 0.88]] }, "mood": { "module": "mood_outfit", "label": "Module 5 (Mood-to-Outfit)", "kws": [["mood", 0.85], ["feeling", 0.5], ["i feel", 0.5], ["mood ke mutabiq", 0.9], ["موڈ", 0.85]] }, "style_dna": { "module": "style_dna", "label": "Module 5 (Style DNA)", "kws": [["style quiz", 0.92], ["style dna", 0.95], ["my style", 0.55], ["style persona", 0.9], ["اسٹائل کوئز", 0.92]] }, "brand": { "module": "brand_storefront", "label": "Module 9 (Designer Storefront)", "kws": [["khaadi", 0.85], ["sana safinaz", 0.85], ["zara shahjahan", 0.85], ["bonanza", 0.85], ["sapphire", 0.85], ["edenrobe", 0.85], ["gul ahmed", 0.85], ["maria b", 0.85], ["nishat", 0.85], ["alkaram", 0.85], ["brand", 0.7], ["storefront", 0.9], ["designer collection", 0.85], ["verified designer", 0.9], ["برانڈ", 0.8]] }, "outfit_search": { "module": "recommendation", "label": "Module 5 (Recommendation Engine)", "kws": [["show me", 0.5], ["looking for", 0.55], ["suggest", 0.6], ["recommend", 0.6], ["outfit", 0.6], ["dress for", 0.6], ["wedding", 0.5], ["eid", 0.5], ["party", 0.5], ["mehndi", 0.5], ["dikhao", 0.6], ["chahiye", 0.55], ["shadi", 0.5], ["چاہیے", 0.55], ["دکھائیں", 0.6], ["دکھاؤ", 0.6], ["شادی", 0.5], ["عید", 0.5], ["آؤٹ فٹ", 0.7]] }, "greeting": { "module": null, "label": "—", "kws": [["hi", 0.95], ["hello", 0.95], ["hey", 0.95], ["salam", 0.95], ["assalam", 0.95], ["assalam o alaikum", 0.98], ["السلام علیکم", 0.98], ["سلام", 0.9], ["ہیلو", 0.95]] } }, "GARMENTS": { "lehenga": ["lehenga", "lehnga", "lengha", "لہنگا", "لہنگے"], "gharara": ["gharara", "ghrara", "غرارہ"], "sharara": ["sharara", "شرارہ"], "shalwar kameez": ["shalwar kameez", "shalwar", "salwar", "kameez", "قمیض", "شلوار"], "saree": ["saree", "sari", "ساڑھی"], "gown": ["gown", "گاؤن"], "kurta": ["kurta", "kurti", "کرتا", "کرتی"], "dupatta": ["dupatta", "duppata", "dopatta", "dupata", "دوپٹہ", "دوپٹے"], "bridal wear": ["bridal wear", "bridal", "dulhan", "دلہن"], "frock": ["frock", "فراک"], "maxi": ["maxi", "میکسی"], "abaya": ["abaya", "عبایا"], "peplum": ["peplum"] }, "COLORS": { "red": ["red", "laal", "lal", "سرخ", "لال"], "blue": ["blue", "neela", "نیلا", "نیلی"], "green": ["green", "hara", "سبز", "ہرا"], "black": ["black", "kala", "کالا", "کالی"], "white": ["white", "safed", "سفید"], "pink": ["pink", "gulabi", "گلابی"], "gold": ["gold", "golden", "sunehri", "سنہری"], "maroon": ["maroon", "میرون"], "yellow": ["yellow", "peela", "پیلا", "پیلی"], "purple": ["purple", "jamni", "جامنی"], "orange": ["orange", "نارنجی"], "silver": ["silver", "chandi", "چاندی"], "navy": ["navy"], "peach": ["peach"], "turquoise": ["turquoise", "firozi", "فیروزی"] }, "FABRICS": { "lawn": ["lawn", "لان"], "chiffon": ["chiffon", "شیفون"], "silk": ["silk", "resham", "ریشم"], "organza": ["organza", "آرگنزا"], "cotton": ["cotton", "کاٹن"], "velvet": ["velvet", "مخمل"], "net": ["net"], "georgette": ["georgette", "جارجٹ"], "linen": ["linen", "لنن"], "chikankari": ["chikankari", "چکن کاری"] }, "BRANDS": ["khaadi", "sana safinaz", "zara shahjahan", "bonanza", "sapphire", "edenrobe", "gul ahmed", "maria b", "nishat", "alkaram"], "UR_NAMES": { "lehenga": "لہنگا", "gharara": "غرارہ", "sharara": "شرارہ", "shalwar kameez": "شلوار قمیض", "saree": "ساڑھی", "gown": "گاؤن", "kurta": "کرتا", "dupatta": "دوپٹہ", "bridal wear": "دلہن کا جوڑا", "frock": "فراک", "maxi": "میکسی", "abaya": "عبایا", "peplum": "پیپلم", "red": "سرخ", "blue": "نیلا", "green": "سبز", "black": "کالا", "white": "سفید", "pink": "گلابی", "gold": "سنہری", "maroon": "میرون", "yellow": "پیلا", "purple": "جامنی", "orange": "نارنجی", "silver": "چاندی", "navy": "نیوی", "peach": "پیچ", "turquoise": "فیروزی", "lawn": "لان", "chiffon": "شیفون", "silk": "ریشم", "organza": "آرگنزا", "cotton": "کاٹن", "velvet": "مخمل", "net": "نیٹ", "georgette": "جارجٹ", "linen": "لنن", "chikankari": "چکن کاری" }, "REPLIES": { "greeting": { "en": "Hi, I'm Glam Bot! Ask me about outfits, sketches, tailors, or hijab styling.", "roman": "Assalam o alaikum! Main Glam Bot hoon — outfits, sketch, darzi ya hijab styling ke baare mein poochiye.", "ur": "السلام علیکم! میں گلیم بوٹ ہوں — آؤٹ فٹ، اسکیچ، درزی یا حجاب اسٹائلنگ کے بارے میں پوچھیں۔" }, "clarify": { "en": "Just to be sure — would you like to try something on, get a sketch, find a tailor, or set a budget?", "roman": "Zara wazahat kar dein — try-on, sketch, darzi ya budget mein se kya chahiye?", "ur": "ذرا وضاحت کر دیں — ٹرائی آن، اسکیچ، درزی یا بجٹ میں سے کیا چاہیے؟" }, "try_on": { "en": "Routing to virtual try-on{d}. Upload or take a full-body photo to continue.", "roman": "Virtual try-on kholta hoon{d}. Full-body photo upload ya capture kijiye.", "ur": "ورچوئل ٹرائی آن کھول رہی ہوں{d}۔ پوری باڈی کی تصویر لیں یا اپ لوڈ کریں۔" }, "sketch": { "en": "Turning that into a tailor-ready sketch prompt{d}.", "roman": "Aap ki baat ko tailor-ready sketch prompt mein badal raha hoon{d}.", "ur": "آپ کی بات کو درزی کے لیے اسکیچ میں بدل رہی ہوں{d}۔" }, "hijab": { "en": "Pulling hijab draping styles that suit your face shape, skin tone and the occasion.", "roman": "Aap ke chehre, rang aur mauqe ke mutabiq hijab draping styles la raha hoon.", "ur": "آپ کے چہرے، رنگ اور موقع کے مطابق حجاب ڈریپنگ اسٹائلز لا رہی ہوں۔" }, "vendor": { "en": "Searching nearby tailors, ranked by distance and trust score.", "roman": "Qareeb ke darzi dhoond raha hoon — doori aur trust score ke hisaab se.", "ur": "قریبی درزی تلاش کر رہی ہوں — فاصلے اور ٹرسٹ اسکور کے مطابق۔" }, "budget_with": { "en": "Got it — building a spend plan around PKR {b:,} across garment, stitching, accessories and shoes.", "roman": "Theek hai — PKR {b:,} ka plan garment, stitching, accessories aur shoes mein banata hoon.", "ur": "ٹھیک ہے — PKR {b:,} کا پلان کپڑے، سلائی، ایکسیسریز اور جوتوں میں بنا رہی ہوں۔" }, "budget_ask": { "en": "Sure — what's your total budget in PKR?", "roman": "Zaroor — aap ka kul budget PKR mein kitna hai?", "ur": "ضرور — آپ کا کل بجٹ روپوں میں کتنا ہے؟" }, "skin_tone": { "en": "Let's find your tone — take a face photo in daylight and I'll build your colour palette.", "roman": "Chaliye aap ka skin tone dekhte hain — din ki roshni mein chehre ki photo lein.", "ur": "آپ کا اسکن ٹون دیکھتے ہیں — دن کی روشنی میں چہرے کی تصویر لیں۔" }, "body": { "en": "Opening body analysis — enter your height or take a full-body photo for measurements.", "roman": "Body analysis khol raha hoon — apna qad likhein ya full-body photo lein.", "ur": "باڈی اینالیسس کھول رہی ہوں — اپنا قد لکھیں یا پوری باڈی کی تصویر لیں۔" }, "mood": { "en": "Tell me your mood, occasion and season and I'll curate a complete look.", "roman": "Apna mood, mauqa aur season batayein, main poora look bana deta hoon.", "ur": "اپنا موڈ، موقع اور موسم بتائیں، میں مکمل لُک تیار کر دوں گی۔" }, "style_dna": { "en": "Starting your 5-question Style DNA quiz.", "roman": "Aap ka 5 sawalon ka Style DNA quiz shuru karta hoon.", "ur": "آپ کا 5 سوالوں کا اسٹائل ڈی این اے کوئز شروع کر رہی ہوں۔" }, "brand": { "en": "Opening the verified storefront{b}.", "roman": "Verified storefront khol raha hoon{b}.", "ur": "تصدیق شدہ اسٹور فرنٹ کھول رہی ہوں{b}۔" }, "outfit_search": { "en": "Here are curated looks{d} matching your request.", "roman": "Ye rahe aap ki request ke mutabiq curated looks{d}.", "ur": "یہ رہے آپ کی درخواست کے مطابق منتخب لُکس{d}۔" }, "image_query": { "en": "Got your photo — sending it to virtual try-on{d}.", "roman": "Photo mil gayi — virtual try-on mein bhej raha hoon{d}.", "ur": "تصویر مل گئی — ورچوئل ٹرائی آن میں بھیج رہی ہوں{d}۔" } }, "FABRIC_PROMPT": { "en": "Which fabric would you like — chiffon, silk, organza, or lawn?", "roman": "Kaun sa fabric chahiye — chiffon, silk, organza ya lawn?", "ur": "آپ کو کون سا کپڑا چاہیے — شیفون، ریشم، آرگنزا یا لان؟" }, "CHIPS": { "skin": { "en": "Analyze my skin tone", "roman": "Mera skin tone dekhein", "ur": "میرا اسکن ٹون دیکھیں", "text": "analyze my skin tone" }, "tailor": { "en": "Find local tailors", "roman": "Qareebi darzi dhoondein", "ur": "قریبی درزی تلاش کریں", "text": "find local tailors" }, "tryon": { "en": "Try something on", "roman": "Try-on karein", "ur": "ٹرائی آن کریں", "text": "I want to try something on" }, "budget": { "en": "Plan my budget", "roman": "Budget banayein", "ur": "بجٹ بنائیں", "text": "plan my budget" }, "sketch": { "en": "Design a dress", "roman": "Dress design karein", "ur": "ڈریس ڈیزائن کریں", "text": "I want to design a dress" }, "hijab": { "en": "Hijab styles", "roman": "Hijab styles", "ur": "حجاب اسٹائلز", "text": "hijab draping styles" }, "mood": { "en": "Mood-based look", "roman": "Mood ke mutabiq look", "ur": "موڈ کے مطابق لُک", "text": "mood based outfit" }, "brands": { "en": "Browse brands", "roman": "Brands dekhein", "ur": "برانڈز دیکھیں", "text": "I want to see a brand storefront" }, "blue": { "en": "Same in blue", "roman": "Wohi blue mein", "ur": "وہی نیلے میں", "text": "show me the same in blue" }, "quiz": { "en": "Style DNA quiz", "roman": "Style DNA quiz", "ur": "اسٹائل کوئز", "text": "style dna quiz" } }, "CHIPS_BY_INTENT": { "null": ["skin", "tailor", "tryon", "budget"], "greeting": ["skin", "tailor", "tryon", "budget"], "clarify": ["tryon", "sketch", "tailor", "budget"], "outfit_search": ["blue", "tryon", "tailor", "budget"], "try_on": ["blue", "skin", "tailor", "budget"], "sketch": ["blue", "tailor", "budget", "tryon"], "hijab": ["skin", "tryon", "brands", "tailor"], "vendor": ["sketch", "budget", "tryon", "mood"], "budget": ["tailor", "brands", "mood", "tryon"], "skin_tone": ["mood", "brands", "tryon", "quiz"], "body": ["tryon", "skin", "tailor", "budget"], "mood": ["skin", "tailor", "budget", "tryon"], "style_dna": ["mood", "skin", "brands", "tryon"], "brand": ["tryon", "budget", "hijab", "tailor"] }, "CONSENT": { "voice": { "en": "To understand your Urdu or English request, FitCheck sends your voice recording (up to 30 seconds) to our server for transcription. The recording is deleted as soon as it is converted to text and is never saved. You can withdraw this consent at any time in Profile > Privacy.", "ur": "آپ کی اردو یا انگلش درخواست سمجھنے کے لیے فٹ چیک آپ کی آواز (زیادہ سے زیادہ 30 سیکنڈ) ٹرانسکرپشن کے لیے سرور کو بھیجتا ہے۔ ٹیکسٹ بنتے ہی ریکارڈنگ حذف ہو جاتی ہے اور محفوظ نہیں کی جاتی۔ آپ کسی بھی وقت پروفائل > پرائیویسی میں رضامندی واپس لے سکتی ہیں۔" }, "image": { "en": "To style your photo, FitCheck sends it securely to our server for analysis. It is processed temporarily and deleted when your session ends unless you choose to save it. Saved photos are encrypted. You can withdraw consent or delete saved media in Profile > Privacy.", "ur": "آپ کی تصویر کو اسٹائل کرنے کے لیے فٹ چیک اسے محفوظ طریقے سے سرور کو بھیجتا ہے۔ تصویر عارضی طور پر پروسیس ہوتی ہے اور سیشن ختم ہوتے ہی حذف ہو جاتی ہے، جب تک آپ اسے محفوظ نہ کریں۔ محفوظ تصاویر انکرپٹ ہوتی ہیں۔ پروفائل > پرائیویسی میں رضامندی واپس لی جا سکتی ہے۔" } }, "ROMAN_HINTS": ["aap", "bajet", "banao", "chahie", "chahiye", "darzi", "dikha", "dikhao", "hai", "hain", "isi", "ka", "kahan", "kaise", "kapray", "kapre", "karo", "ke", "khaka", "ki", "kijiye", "ko", "kya", "liye", "main", "mein", "mera", "meri", "mujhe", "naksha", "paisay", "par", "pe", "pehen", "pehn", "rang", "rupay", "sasta", "shadi", "wahi", "wala", "wali", "wohi"], "FOLLOWUP": "\\b(same|that one|it too|also|isi|wohi|wahi|us mein|us me)\\b|وہی|اسی", "THRESHOLD": 0.7, "MAX_CHARS": 500, "MAX_VOICE": 30 };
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
        const MAIN_CHIPS = ['skin', 'tailor', 'tryon', 'budget', 'sketch', 'hijab', 'mood', 'brands', 'quiz'];
        const quickActions = (intent, lang) => (['outfit_search', 'try_on', 'sketch'].includes(intent) ? ['blue'] : []).concat(MAIN_CHIPS)
          .map((k) => ({ label: D.CHIPS[k][lang], text: D.CHIPS[k].text }));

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

        // ============================================================ multi-line composer
        // The SHELL has a one-line <input>; long text scrolled sideways and hid what was typed.
        // Swap it for a textarea that grows up to ~5 lines, styled exactly like the original input.
        (function upgradeComposer() {
          const old = root.querySelector('[data-r="input"]');
          const ta = document.createElement('textarea');
          ta.setAttribute('data-r', 'input'); ta.rows = 1; ta.autocomplete = 'off';
          ta.style.cssText = 'flex:1;border:none;outline:none;font-size:13px;font-family:inherit;padding:8px 4px;' +
            'background:transparent;min-width:0;color:var(--ink);resize:none;line-height:1.45;max-height:112px;' +
            'overflow-y:hidden;display:block;margin:0;';
          old.replaceWith(ta);
          root.querySelector('[data-r="compose"]').style.alignItems = 'flex-end';
        })();
        function autoGrow() {
          const el = $('input'); el.style.height = 'auto';
          const h = Math.min(el.scrollHeight, 112); el.style.height = h + 'px';
          el.style.overflowY = el.scrollHeight > 112 ? 'auto' : 'hidden';
        }
        function setInput(v) { $('input').value = v || ''; autoGrow(); updateCounter(); }

        // ============================================================ extra UI strings (added; existing ones unchanged)
        Object.assign(UI.en, {
          transcribing: 'Converting your voice to text…', noSpeech: "I couldn't hear anything — please try again.",
          micBlocked: 'Microphone permission is blocked. Allow it in the browser address bar.', sketching: 'Drawing your sketch…',
          copied: 'Copied!', copyFail: 'Could not copy.', editing: 'Edit your message and press Send (Esc to cancel).', editCancel: 'Edit cancelled.',
          backend: 'Cannot reach Glam Bot. Make sure the backend is running (uvicorn main:app).', tooShort: 'Recording was too short.',
          copy: 'Copy', edit: 'Edit', delConfirm: 'Delete this conversation and all its messages?', empty: 'No conversations yet.',
          voiceNote: 'Record a voice note', voiceAttached: 'Voice note attached — add more or press Send.', noMic: 'No microphone found.',
          removeVoice: 'Remove voice note', removePhoto: 'Remove photo',
          attachAudio: 'Attach an audio file', audioTooLong: 'Audio must be shorter than 2 minutes.', pasted: 'Photo pasted — add text or press Send.',
          sendFail: 'Something went wrong while replying. Please try again.', dropHere: 'Drop a photo or audio file',
          unsupported: 'This file type is not supported. Please attach a photo (JPG, PNG, WEBP) or an audio file.',
          voiceReview: 'Voice note ready. Check the text below, edit it if needed, then press Send.',
          voiceLow: "I'm not sure I heard that clearly. Please check and fix the text below before sending.",
          needText: '', playFail: 'Could not play the voice note.', stop: 'Stop', stopping: 'Stopping…'
        });
        Object.assign(UI.ur, {
          transcribing: 'آپ کی آواز کو ٹیکسٹ میں بدلا جا رہا ہے…', noSpeech: 'کچھ سنائی نہیں دیا — دوبارہ کوشش کریں۔',
          micBlocked: 'مائیکروفون کی اجازت بند ہے۔ براؤزر میں اجازت دیں۔', sketching: 'آپ کا خاکہ بن رہا ہے…',
          copied: 'کاپی ہو گیا!', copyFail: 'کاپی نہیں ہو سکا۔', editing: 'پیغام میں ترمیم کریں اور بھیجیں (منسوخ کرنے کے لیے Esc)۔', editCancel: 'ترمیم منسوخ۔',
          backend: 'گلیم بوٹ سے رابطہ نہیں ہو سکا۔ بیک اینڈ چلائیں۔', tooShort: 'ریکارڈنگ بہت مختصر تھی۔',
          copy: 'کاپی', edit: 'ترمیم', delConfirm: 'کیا یہ گفتگو اور اس کے تمام پیغامات حذف کر دیں؟', empty: 'ابھی کوئی گفتگو نہیں۔',
          voiceNote: 'وائس نوٹ ریکارڈ کریں', voiceAttached: 'وائس نوٹ شامل ہو گیا — مزید لکھیں یا بھیجیں۔', noMic: 'مائیکروفون نہیں ملا۔',
          removeVoice: 'وائس نوٹ ہٹائیں', removePhoto: 'تصویر ہٹائیں',
          attachAudio: 'آڈیو فائل شامل کریں', audioTooLong: 'آڈیو 2 منٹ سے کم ہونی چاہیے۔', pasted: 'تصویر پیسٹ ہو گئی — لکھیں یا بھیجیں۔',
          sendFail: 'جواب دیتے وقت مسئلہ پیش آیا۔ دوبارہ کوشش کریں۔', dropHere: 'تصویر یا آڈیو فائل یہاں چھوڑیں',
          unsupported: 'یہ فائل قسم تعاون یافتہ نہیں۔ براہ کرم تصویر (JPG، PNG، WEBP) یا آڈیو فائل شامل کریں۔',
          voiceReview: 'وائس نوٹ تیار ہے۔ نیچے متن دیکھیں، ضرورت ہو تو درست کریں، پھر بھیجیں۔',
          voiceLow: 'مجھے آواز واضح سنائی نہیں دی۔ بھیجنے سے پہلے نیچے کا متن دیکھ کر درست کریں۔',
          needText: '', playFail: 'وائس نوٹ نہیں چلایا جا سکا۔', stop: 'روکیں', stopping: 'روکا جا رہا ہے…'
        });

        // ============================================================ state
        const userId = host.userId || 'anonymous';
        let uiLang = host.language === 'ur' ? 'ur' : 'en';
        let threads = [], activeId = null, pendingImg = null, pendingVoice = null, editingMessage = null;
        let consent = { voice: false, image: false };
        const msgs = new Map();                       // message id -> message object (for copy / edit / hand-off)
        const liveJobs = new Map();                   // chat id -> reply this page is streaming right now
        const pollers = new Map();                    // chat id -> timer: reply still running on the server (after a refresh)
        const histCache = new Map();                  // chat id -> history rows (switching chats feels instant)
        const stopping = new Set();
        let threadsLoaded = false;
        const isBusy = () => !!activeId && (liveJobs.has(activeId) || pollers.has(activeId));
        const sessGet = () => { try { return window.sessionStorage.getItem('fc.m4:active:' + userId); } catch (e) { return null; } };
        const sessSet = (v) => { try { v ? window.sessionStorage.setItem('fc.m4:active:' + userId, v) : window.sessionStorage.removeItem('fc.m4:active:' + userId); } catch (e) { } };
        const t = (k) => UI[uiLang][k];
        const isUrdu = (s) => URDU_RE.test(s || '');
        const uid = () => 'tmp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

        const MODULE_LABEL = { dress_sketch: 'Module 6 (Dress Sketch Generator)' };
        Object.values(D.INTENTS).forEach((s) => { if (s.module) MODULE_LABEL[s.module] = s.label; });

        // ============================================================ backend
        const API_ORIGIN = (host.apiBase || (/^https?:$/.test(location.protocol) && location.port === '8001' ? location.origin : 'http://127.0.0.1:8001')).replace(/\/$/, '');
        const API_BASE = API_ORIGIN + '/api/chat';
        const mediaUrl = (u) => !u ? null : (/^(https?:|data:|blob:)/.test(u) ? u : API_ORIGIN + u);
        const kConsent = () => 'fc.m4:consent:' + userId;
        const kActive = () => 'fc.m4:active:' + userId;

        async function apiFetch(path, options = {}) {
          const response = await fetch(API_BASE + path, options);
          if (!response.ok) {
            let detail = '';
            try { detail = (await response.json()).detail || ''; } catch (e) { }
            const err = new Error(detail || ('Server error ' + response.status));
            err.status = response.status;
            throw err;
          }
          return response.json();
        }

        // POST form data and read the NDJSON event stream line by line
        async function streamPost(path, fd, onEvent) {
          const res = await fetch(API_BASE + path, { method: 'POST', body: fd });
          if (!res.ok) {
            let detail = '';
            try { detail = (await res.json()).detail || ''; } catch (e) { }
            const err = new Error(detail || ('Server error ' + res.status)); err.status = res.status; throw err;
          }
          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let buf = '';
          for (; ;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            let i;
            while ((i = buf.indexOf('\n')) >= 0) {
              const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
              if (line) onEvent(JSON.parse(line));
            }
          }
          if (buf.trim()) onEvent(JSON.parse(buf.trim()));
        }

        // ============================================================ layer (fixes overlays not being clickable)
        // glambot.css sets pointer-events:none on the layer, so sheets (consent, attach, camera) need it re-enabled.
        function openLayer(html) { const l = $('layer'); l.innerHTML = html; l.style.pointerEvents = 'auto'; }
        function closeLayer() { const l = $('layer'); l.innerHTML = ''; l.onclick = null; l.style.pointerEvents = ''; }

        // ============================================================ rendering
        function applyLang() {
          const rtl = uiLang === 'ur';
          ['chat', 'chips', 'compose'].forEach((id) => $(id).setAttribute('dir', rtl ? 'rtl' : 'ltr'));
          $('input').placeholder = t('ph'); $('input').classList.toggle('urdu', rtl);
          $('input').style.fontFamily = rtl ? 'var(--urdu)' : 'inherit';
          $('input').dir = 'auto';
        }

        // ============================================================ voice-note bubble
        const fmtDur = (sec) => { sec = Math.max(0, Math.round(sec || 0)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
        function fakePeaks(seed) {                       // fallback when a note has no stored waveform
          let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
          const out = []; for (let i = 0; i < 36; i++) { h = (h * 1664525 + 1013904223) >>> 0; out.push(15 + (h >>> 8) % 70); }
          return out;
        }
        function vnHTML(src, meta, variant) {
          const peaks = meta && meta.peaks && meta.peaks.length ? meta.peaks : fakePeaks(src);
          const bars = peaks.map((p) => `<i style="display:block;flex:1;min-width:2px;max-width:4px;border-radius:2px;background:currentColor;opacity:.4;height:${Math.max(4, Math.round(p * 0.28))}px"></i>`).join('');
          const btn = variant === 'light' ? 'background:#55554F;color:#fff' : 'background:rgba(255,255,255,.92);color:#444';
          return `<div class="vn" data-src="${esc(src)}" style="display:flex;align-items:center;gap:9px;min-width:190px;max-width:260px;color:inherit">` +
            `<button type="button" class="vn-play" aria-label="Play voice note" style="flex:none;width:32px;height:32px;border-radius:50%;border:none;${btn};font-size:12px;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0">▶</button>` +
            `<div class="vn-wave" style="flex:1;display:flex;align-items:center;gap:2px;height:30px">${bars}</div>` +
            `<span class="vn-time" style="flex:none;font-size:11px;opacity:.85;font-variant-numeric:tabular-nums">${fmtDur(meta && meta.seconds)}</span></div>`;
        }
        let vnAudio = null, vnEl = null;
        function vnProgress(el, frac) { const bars = el.querySelectorAll('.vn-wave i'); const n = Math.round(frac * bars.length); bars.forEach((b, i) => { b.style.opacity = i < n ? '1' : '.4'; }); }
        function vnReset(el) { if (!el) return; vnProgress(el, 0); const b = el.querySelector('.vn-play'); if (b) b.textContent = '▶'; }
        function vnToggle(el) {
          const btn = el.querySelector('.vn-play');
          if (vnAudio && vnEl === el) {
            if (vnAudio.paused) { vnAudio.play(); btn.textContent = '❚❚'; } else { vnAudio.pause(); btn.textContent = '▶'; }
            return;
          }
          if (vnAudio) { vnAudio.pause(); vnReset(vnEl); }
          const a = new Audio(el.dataset.src); vnAudio = a; vnEl = el;
          a.addEventListener('timeupdate', () => vnProgress(el, a.currentTime / (a.duration || 1)));
          a.addEventListener('ended', () => { vnReset(el); if (vnAudio === a) { vnAudio = null; vnEl = null; } });
          a.play().then(() => { btn.textContent = '❚❚'; }).catch(() => toast(t('playFail')));
        }
        root.addEventListener('click', (e) => { const b = e.target.closest('.vn-play'); if (b) vnToggle(b.closest('.vn')); });

        // Light formatting for bot replies: **bold**, line breaks, bullet lines
        function formatText(s) {
          s = String(s || '').replace(/<\s*\/?\s*(start_of_image|end_of_image|image_soft_token|start_of_turn|end_of_turn)\s*>/gi, '')
            .replace(/₹\s*/g, 'Rs ').replace(/\bINR\s*/g, 'Rs ').trim();
          let h = esc(s);
          h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\n)\s*[*-]\s+/g, '$1• ');
          return h.replace(/\n/g, '<br>');
        }

        function bubbleHTML(m) {
          const urdu = isUrdu(m.text);
          let inner = '';
          if (m.role === 'user') {
            if (m.imgSrc) inner += `<span class="photo-note">📷</span><img class="thumb" src="${esc(m.imgSrc)}" alt="">` + (m.text || m.audioSrc ? '<br>' : '');
            if (m.audioSrc) inner += vnHTML(m.audioSrc, m.audioMeta, 'bubble') + (m.text ? '<div style="height:1px;background:rgba(255,255,255,.28);margin:8px 0 7px"></div>' : '');
            inner += esc(m.text || '');
          } else {
            inner += m.text ? formatText(m.text) : (m.sketchPending ? '' : '<span class="typing"><i></i><i></i><i></i></span>');
            if (m.sketchPending) {
              inner += `<div class="photo-note" style="margin-top:8px">✏️ ${esc(t('sketching'))} <span class="typing"><i></i><i></i><i></i></span></div>`;
            }
            if (m.imgSrc) {
              inner += `<a href="${esc(m.imgSrc)}" target="_blank" rel="noopener"><img class="thumb" src="${esc(m.imgSrc)}" alt="Design sketch" style="width:100%;max-width:260px;background:#fff"></a>`;
            }
          }
          let extra = '';
          if (m.role === 'bot' && m.module && !m.streaming) {
            extra = String(m.module).split(',').filter(Boolean).map((mod) =>
              `<div class="route-card" data-mod="${esc(mod)}"><div class="ic">${ROUTE_ICON[mod] || '✦'}</div><div class="t">${esc(MODULE_LABEL[mod] || mod)}</div><div class="go">${esc(t('open'))} →</div></div>`).join('');
          }
          return `<div class="bubble ${urdu ? 'urdu' : ''}" dir="auto">${inner}${extra}</div>`;
        }

        function actionsEl(m) {
          const actions = document.createElement('div');
          actions.className = 'prompt-actions';
          let html = `<button type="button" class="prompt-copy" data-tooltip="${esc(t('copy'))}" aria-label="Copy"><span>▢</span></button>`;
          if (m.role === 'user') html += `<button type="button" class="prompt-edit" data-tooltip="${esc(t('edit'))}" aria-label="Edit"><span>✎</span></button>`;
          actions.innerHTML = html;
          if (m.role === 'bot') actions.style.justifyContent = 'flex-start';
          actions.querySelector('.prompt-copy').addEventListener('click', async () => {
            try { await navigator.clipboard.writeText(m.text || ''); toast(t('copied')); }
            catch (e) {
              // fallback for non-secure origins
              const ta = document.createElement('textarea'); ta.value = m.text || ''; document.body.appendChild(ta); ta.select();
              try { document.execCommand('copy'); toast(t('copied')); } catch (er) { toast(t('copyFail')); } ta.remove();
            }
          });
          const editBtn = actions.querySelector('.prompt-edit');
          if (editBtn) editBtn.addEventListener('click', () => startEdit(m));
          return actions;
        }

        function fillRow(row, m) {
          row.className = 'row ' + m.role;
          row.dataset.id = m.id;
          row.innerHTML = bubbleHTML(m);
          const canAct = m.role === 'user' ? !String(m.id).startsWith('tmp-') : (!m.streaming && m.text && m.intent !== 'greeting');
          if (canAct) {
            const a = actionsEl(m);
            row.appendChild(a);
            if (m.role === 'bot') {           // glambot.css only reveals actions on hover for user rows
              const show = (v) => { a.style.opacity = v ? '1' : ''; a.style.visibility = v ? 'visible' : ''; };
              row.onmouseenter = () => show(true); row.onmouseleave = () => show(false);
              row.onclick = (e) => { if (!e.target.closest('a,.route-card,button')) show(true); };
            }
          }
          row.querySelectorAll('.route-card').forEach((c) => c.addEventListener('click', () => navigate(m, c.dataset.mod)));
        }

        const nearBottom = () => { const c = $('chat'); return c.scrollHeight - c.scrollTop - c.clientHeight < 120; };
        function addRow(m, scroll = true) {
          msgs.set(m.id, m);
          const row = document.createElement('div');
          fillRow(row, m);
          $('chat').appendChild(row);
          if (scroll) $('chat').scrollTop = $('chat').scrollHeight;
          return row;
        }
        function updateRow(row, m, oldId) {
          if (oldId && oldId !== m.id) msgs.delete(oldId);
          msgs.set(m.id, m);
          const stick = nearBottom();
          fillRow(row, m);
          if (stick) $('chat').scrollTop = $('chat').scrollHeight;
        }

        // Hand-off to another module. The host app receives everything the next module needs:
        //   sketchImage    absolute URL of the sketch Glam Bot drew (or null)
        //   sketchPrompt   the English description the sketch was drawn from (Module 6 can continue from it)
        //   referencePhoto absolute URL of the photo the user shared earlier in this chat (or null)
        function navigate(m, mod) {
          mod = mod || String(m.module || '').split(',')[0];
          const all = Array.from(msgs.values());
          const upTo = all.slice(0, all.indexOf(m) >= 0 ? all.indexOf(m) : all.length);
          const photoMsg = upTo.reverse().find((x) => x.role === 'user' && x.imgSrc);
          const payload = {
            module: mod, intent: m.intent, text: m.userText || '', entities: extractEntities(m.userText || ''),
            sketchImage: m.imgSrc || null, sketchPrompt: m.sketchPrompt || null,
            referencePhoto: photoMsg ? photoMsg.imgSrc : null, image: m.imgSrc || (photoMsg && photoMsg.imgSrc) || null
          };
          if (host.onNavigate) host.onNavigate(mod, payload);
          else toast('Hand-off to ' + (MODULE_LABEL[mod] || mod) + ' (host app not connected)');
        }
        function renderChips(chips) {
          $('chips').innerHTML = (chips || []).slice(0, 12).map((c) => `<button class="chip ${uiLang === 'ur' || isUrdu(c.label) ? 'urdu' : ''}" data-t="${esc(c.text)}">✦ ${esc(c.label)}</button>`).join('');
          $('chips').querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => send(b.dataset.t)));
        }
        let toastTimer;
        function toast(msg, ms) {
          const old = root.querySelector('.toast'); if (old) old.remove();
          const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; root.appendChild(el);
          clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), ms || 2600);
        }
        const chipLang = () => uiLang === 'ur' ? 'ur' : 'en';

        // ============================================================ threads
        function toDisplay(r) {
          return {
            id: r.id, role: r.role, intent: r.intent, module: r.module, sketchPrompt: r.sketch_prompt || null,
            text: r.intent === 'greeting' ? D.REPLIES.greeting[uiLang === 'ur' ? 'ur' : 'en'] : r.content,
            imgSrc: mediaUrl(r.image_url), audioSrc: mediaUrl(r.audio_url), audioMeta: r.audio_meta || null,
            ts: Date.parse(r.created_at)
          };
        }

        function renderHistory(rows) {
          $('chat').innerHTML = ''; msgs.clear();
          let lastUser = '';
          rows.map(toDisplay).forEach((m) => {
            if (m.role === 'user') lastUser = m.text; else m.userText = lastUser;
            addRow(m, false);
          });
          const job = liveJobs.get(activeId);
          if (job) job.botRow = addRow(job.bm, false);        // a reply still streaming into this chat continues here
          $('chat').scrollTop = $('chat').scrollHeight;
          const lastBot = rows.filter((r) => r.role === 'bot').pop();
          renderChips(quickActions(lastBot ? lastBot.intent : null, chipLang()));
        }

        function setSendMode() {
          const b = $('btn-send'), stop = isBusy();
          b.textContent = stop ? '■' : '➤'; b.title = stop ? t('stop') : '';
          b.setAttribute('aria-label', stop ? 'Stop' : 'Send'); b.disabled = false;
        }
        function stopPoll(tid) { const id = pollers.get(tid); if (id) clearInterval(id); pollers.delete(tid); setSendMode(); }
        function startPoll(tid) {
          if (pollers.has(tid)) return;
          pollers.set(tid, setInterval(async () => {
            try {
              const st = await apiFetch(`/status/${encodeURIComponent(userId)}/${encodeURIComponent(tid)}`);
              if (st.running) return;
              stopPoll(tid); histCache.delete(tid);
              if (activeId === tid) await openThread(tid, { force: true });
            } catch (e) { /* server busy or restarting: keep trying */ }
          }, 1500));
          setSendMode();
        }
        // After a refresh / switching back: is Glam Bot still writing the reply of this chat?
        async function checkRunning(tid) {
          if (liveJobs.has(tid) || pollers.has(tid)) return;
          try {
            const st = await apiFetch(`/status/${encodeURIComponent(userId)}/${encodeURIComponent(tid)}`);
            if (st.running && activeId === tid && !liveJobs.has(tid)) {
              if (!$('chat').querySelector('[data-id="tmp-running"]')) addRow({ id: 'tmp-running', role: 'bot', text: '', streaming: true });
              startPoll(tid);
            }
          } catch (e) { /* ignore */ }
        }

        async function openThread(id, opts) {
          opts = opts || {};
          activeId = id; sessSet(id); editingMessage = null;
          const cached = histCache.get(id);
          if (cached && !opts.force) renderHistory(cached);
          else { $('chat').innerHTML = ''; msgs.clear(); addRow({ id: 'tmp-loading', role: 'bot', text: '', streaming: true }, false); }
          setSendMode();
          try {
            const rows = await apiFetch(`/history/${encodeURIComponent(userId)}/${encodeURIComponent(id)}`);
            if (activeId !== id) return;                          // the user already moved on
            const changed = !cached || opts.force || cached.length !== rows.length ||
              (rows.length && cached[cached.length - 1].id !== rows[rows.length - 1].id);
            histCache.set(id, rows);
            if (changed) renderHistory(rows);
            checkRunning(id);
          } catch (error) {
            console.error('Could not load chat history:', error);
            if (error.status === 404) { threads = threads.filter((x) => x.id !== id); histCache.delete(id); return startDraft(); }
            const ld = $('chat').querySelector('[data-id="tmp-loading"]'); if (ld) ld.remove();
            toast(t('backend'));
          }
        }

        // A new chat is only a draft on screen; it is saved (and appears in history) after the first message.
        function startDraft() {
          activeId = null; sessSet(null); setSendMode();
          editingMessage = null; pendingImg = null; pendingVoice = null; renderPending(); setInput('');
          $('chat').innerHTML = '';
          msgs.clear();
          addRow({ id: 'tmp-greeting', role: 'bot', intent: 'greeting',
                   text: D.REPLIES.greeting[uiLang === 'ur' ? 'ur' : 'en'] }, false);
          renderChips(quickActions(null, chipLang()));
        }
        async function newThread() { startDraft(); }
        async function ensureThread() {
          if (activeId) return activeId;
          const fd = new FormData(); fd.append('user_id', userId); fd.append('language', uiLang);
          const th = await apiFetch('/threads', { method: 'POST', body: fd });
          threads.unshift({ id: th.id, title: th.title || 'New Chat', createdAt: Date.now(), updatedAt: Date.now() });
          activeId = th.id;
          return th.id;
        }

        function showHistory(refresh) {
          if (refresh !== false) loadThreads().then(() => { if (root.querySelector('.side.open')) showHistory(false); });
          const sorted = threads.slice().sort((a, b) => b.updatedAt - a.updatedAt);
          const layer = $('layer');
          layer.style.pointerEvents = '';
          layer.innerHTML = `
            <div class="scrim open" data-r="h-scrim"></div>
            <div class="side open ${uiLang === 'ur' ? 'rtl' : ''}">
              <div class="hd"><h3>${esc(t('hist'))}</h3><button class="circle-btn" data-r="h-close">✕</button></div>
              <div style="padding:0 16px 12px"><button class="btn primary" data-r="h-new">${esc(t('newChat'))}</button></div>
              <div class="threads">
                ${sorted.length ? sorted.map((th) => `
                  <div class="thread ${th.id === activeId ? 'active' : ''}" data-id="${esc(th.id)}">
                    <div class="tt"><b dir="auto">${esc(th.title)}</b><small>${new Date(th.updatedAt).toLocaleString()}</small></div>
                    <button class="del" data-del="${esc(th.id)}" title="${esc(t('del'))}">🗑</button>
                  </div>`).join('') : `<p style="padding:16px">${esc(t('empty'))}</p>`}
              </div>
            </div>`;

          layer.onclick = async (e) => {
            if (e.target.closest('[data-r="h-close"]') || e.target.closest('[data-r="h-scrim"]')) { closeLayer(); return; }
            if (e.target.closest('[data-r="h-new"]')) { closeLayer(); await newThread(); return; }
            const delButton = e.target.closest('[data-del]');
            if (delButton) {
              e.stopPropagation();
              const id = delButton.dataset.del;
              if (!confirm(t('delConfirm'))) return;
              try {
                await apiFetch(`/threads/${encodeURIComponent(userId)}/${encodeURIComponent(id)}`, { method: 'DELETE' });
                threads = threads.filter((th) => th.id !== id);
                if (id === activeId) startDraft();
                histCache.delete(id);
                showHistory(false);
              } catch (error) { console.error(error); toast(t('backend')); }
              return;
            }
            const thread = e.target.closest('.thread');
            if (thread) { closeLayer(); if (thread.dataset.id !== activeId) await openThread(thread.dataset.id); }
          };
        }

        // ============================================================ edit
        function startEdit(m) {
          if (isBusy()) return;
          editingMessage = { id: m.id, text: m.text, imgSrc: m.imgSrc, audioSrc: m.audioSrc, audioMeta: m.audioMeta, threadId: activeId };
          pendingImg = null; pendingVoice = null; renderPending();
          setInput(m.text || '');
          $('input').focus();
          toast(t('editing'), 3500);
        }
        function cancelEdit() { if (editingMessage) { editingMessage = null; setInput(''); toast(t('editCancel')); } }

        // ============================================================ send pipeline (streaming)
        function dataUrlToBlob(dataUrl) {
          const [head, b64] = dataUrl.split(',');
          const mime = (head.match(/data:(.*?);/) || [])[1] || 'image/jpeg';
          const bin = atob(b64); const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          return new Blob([arr], { type: mime });
        }

        async function send(textOverride) {
          if (isBusy()) return;
          const typed = (textOverride !== undefined ? textOverride : $('input').value).trim();
          const edit = editingMessage && editingMessage.threadId === activeId ? editingMessage : null;
          const img = edit ? null : pendingImg;
          const voice = edit ? null : pendingVoice;          // text is optional: the voice note's own transcript is used
          const text = typed;
          if (!text && !img && !voice && !(edit && (edit.imgSrc || edit.audioSrc))) return;
          if (text.length > D.MAX_CHARS) { toast(t('limit')); return; }
          if (!activeId) {
            try { await ensureThread(); } catch (error) { console.error(error); toast(t('backend')); return; }
          }
          const tid = activeId;

          setInput(''); pendingImg = null; pendingVoice = null; editingMessage = null; renderPending();

          // Editing: drop the edited prompt and everything after it from the screen (the server keeps the old version)
          if (edit) {
            const rows = Array.from($('chat').children);
            const idx = rows.findIndex((r) => r.dataset.id === edit.id);
            if (idx >= 0) rows.slice(idx).forEach((r) => { msgs.delete(r.dataset.id); r.remove(); });
          }

          const um = { id: uid(), role: 'user', text, imgSrc: edit ? edit.imgSrc : img,
                       audioSrc: edit ? edit.audioSrc : (voice && voice.src), audioMeta: edit ? edit.audioMeta : (voice && voice.meta) };
          const bm = { id: uid(), role: 'bot', text: '', streaming: true, userText: text };
          const job = { tid, um, bm, userRow: addRow(um), botRow: addRow(bm) };
          liveJobs.set(tid, job); histCache.delete(tid); setSendMode();
          // true while this chat is on screen (the user may switch chats while the reply is being written)
          const showing = () => activeId === tid && job.botRow && job.botRow.isConnected;

          const fd = new FormData();
          fd.append('user_id', userId);
          fd.append('thread_id', tid);
          fd.append('language', uiLang);
          let path;
          if (edit) { path = '/edit/stream'; fd.append('message_id', edit.id); fd.append('new_text', text); }
          else {
            path = '/message/stream'; fd.append('text', text);
            if (img) fd.append('image', dataUrlToBlob(img), 'photo.jpg');
            if (voice) { fd.append('audio_url', voice.url); fd.append('audio_meta', JSON.stringify(voice.meta || {})); }
          }

          try {
            await streamPost(path, fd, (ev) => {
              if (ev.type === 'meta') {
                const old = um.id; um.id = ev.user_message_id;
                if (ev.user_image_url) um.imgSrc = mediaUrl(ev.user_image_url);
                if (ev.user_audio_url) um.audioSrc = mediaUrl(ev.user_audio_url);
                if (job.userRow.isConnected) updateRow(job.userRow, um, old);
                const th = threads.find((x) => x.id === tid); if (th && ev.title) th.title = ev.title;
              } else if (ev.type === 'status' && ev.stage === 'sketch') {
                bm.sketchPending = true; if (showing()) updateRow(job.botRow, bm);
              } else if (ev.type === 'token') {
                bm.text += ev.text; if (showing()) updateRow(job.botRow, bm);
              } else if (ev.type === 'replace') {
                bm.text = ev.text; if (showing()) updateRow(job.botRow, bm);
              } else if (ev.type === 'image') {
                bm.imgSrc = mediaUrl(ev.url); bm.sketchPending = false; if (showing()) updateRow(job.botRow, bm);
              } else if (ev.type === 'error') {
                toast(ev.message);
              } else if (ev.type === 'done') {
                const old = bm.id;
                Object.assign(bm, {
                  id: ev.bot_message_id, text: ev.reply || bm.text, intent: ev.intent, module: ev.routed_module,
                  sketchPrompt: ev.sketch_prompt || null,
                  imgSrc: mediaUrl(ev.image_url) || bm.imgSrc, streaming: false, sketchPending: false
                });
                if (showing()) { updateRow(job.botRow, bm, old); renderChips(quickActions(ev.intent, chipLang())); }
                const th = threads.find((x) => x.id === tid);
                if (th) { th.updatedAt = Date.now(); if (ev.title) th.title = ev.title; }
                if (host.onRouted) host.onRouted({ intent: ev.intent, module: ev.routed_module, confidence: null, language: ev.language || uiLang, entities: extractEntities(text), clarify: false });
              }
            });
            if (bm.streaming) { bm.streaming = false; bm.sketchPending = false; if (showing()) updateRow(job.botRow, bm); }
          } catch (error) {
            console.error('Message sending failed:', error);
            const why = error.status ? (error.message || t('backend')) : t('backend');
            if (String(um.id).startsWith('tmp-') && !edit) {
              // the server never accepted the message: take it back so the user can resend
              job.botRow.remove(); job.userRow.remove(); msgs.delete(bm.id); msgs.delete(um.id);
              if (activeId === tid) { setInput(typed); pendingImg = img; pendingVoice = voice; renderPending(); }
            } else {
              bm.streaming = false; bm.sketchPending = false; bm.intent = 'error'; bm.module = null;
              bm.text = (bm.text ? bm.text + '\n\n' : '') + '⚠ ' + t('sendFail') + ' (' + why + ')';
              if (showing()) updateRow(job.botRow, bm);
            }
            toast(why, 4500);
          } finally {
            liveJobs.delete(tid); histCache.delete(tid); setSendMode();
            if (activeId === tid) $('input').focus();
          }
        }

        // Stop button: the server ends the reply, saves what was written and adds "Terminated by user."
        async function stopReply() {
          const tid = activeId;
          if (!tid || stopping.has(tid)) return;
          stopping.add(tid); $('btn-send').style.opacity = '.5'; toast(t('stopping'), 2500);
          try {
            const fd = new FormData(); fd.append('user_id', userId); fd.append('thread_id', tid);
            await apiFetch('/stop', { method: 'POST', body: fd });
            if (!liveJobs.has(tid)) {                         // reply was started before a refresh: reload the chat
              stopPoll(tid); histCache.delete(tid);
              if (activeId === tid) await openThread(tid, { force: true });
            }
          } catch (error) { console.error('Stop failed:', error); toast(t('backend')); }
          finally { stopping.delete(tid); $('btn-send').style.opacity = ''; }
        }

        $('btn-send').addEventListener('click', () => { if (isBusy()) stopReply(); else send(); });
        $('input').addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
          else if (e.key === 'Escape') cancelEdit();
        });
        function updateCounter() { const n = $('input').value.length; $('counter').textContent = n > 380 ? n + ' / ' + D.MAX_CHARS : ''; $('counter').classList.toggle('warn', n > D.MAX_CHARS); }
        $('input').addEventListener('input', () => { autoGrow(); updateCounter(); });

        // ============================================================ consent (FE-1.6)
        function askConsent(scope) {
          return new Promise(async (resolve) => {
            if (host.consent && host.consent.has && await host.consent.has(scope)) return resolve(true);
            if (host.consent && host.consent.request) return resolve(!!(await host.consent.request(scope, D.CONSENT[scope])));
            if (consent[scope]) return resolve(true);
            const txt = D.CONSENT[scope][uiLang === 'ur' ? 'ur' : 'en'];
            openLayer(`<div class="overlay"><div class="sheet" dir="${uiLang === 'ur' ? 'rtl' : 'ltr'}"><h3>${esc(t(scope === 'voice' ? 'consentV' : 'consentI'))}</h3><p class="${uiLang === 'ur' ? 'urdu' : ''}">${esc(txt)}</p><button class="btn primary" data-r="c-ok">${esc(t('allow'))}</button><button class="btn ghost" data-r="c-no">${esc(t('notNow'))}</button></div></div>`);
            $('c-ok').onclick = () => { consent[scope] = true; store.set(kConsent(), consent); closeLayer(); resolve(true); };
            $('c-no').onclick = () => { closeLayer(); resolve(false); };
          });
        }

        // ============================================================ photo input (FE-4.7): camera or gallery, sent with the text
        function renderPending() {
          const p = $('pending');
          if (!pendingImg && !pendingVoice) { p.style.display = 'none'; p.innerHTML = ''; return; }
          p.style.display = 'flex';
          p.innerHTML = (pendingImg ? `<img src="${pendingImg}" alt="">` : '') +
            (pendingVoice ? `<div style="flex:1;min-width:0">${vnHTML(pendingVoice.src, pendingVoice.meta, 'light')}</div>`
                          : `<span>${esc(t('photoNote'))}</span>`) +
            (pendingVoice ? `<button data-r="p-v" title="${esc(t('removeVoice'))}">🎙✕</button>` : '') +
            (pendingImg ? `<button data-r="p-x" title="${esc(t('removePhoto'))}">✕</button>` : '');
          if (pendingVoice) $('p-v').onclick = () => { pendingVoice = null; renderPending(); };
          if (pendingImg) $('p-x').onclick = () => { pendingImg = null; renderPending(); };
        }
        // Downscale large photos in the browser so uploads are fast (max 1280 px, JPEG)
        function shrinkImage(src, cb) {
          const im = new Image();
          im.onload = () => {
            const s = Math.min(1, 1280 / Math.max(im.width, im.height));
            const c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
            cb(c.toDataURL('image/jpeg', 0.88));
          };
          im.onerror = () => toast('Unsupported image.');
          im.src = src;
        }
        function setPending(dataUrl) {
          if (editingMessage) cancelEdit();
          pendingImg = dataUrl; renderPending(); $('input').focus();
        }

        $('btn-plus').addEventListener('click', async () => {
          if (isBusy()) return;
          if (!(await askConsent('image'))) return;
          openLayer(`<div class="overlay" data-r="ov"><div class="sheet" dir="${uiLang === 'ur' ? 'rtl' : 'ltr'}"><h3>${esc(t('attach'))}</h3>
            <div class="opt" data-r="o-cam"><div class="ic">📷</div>${esc(t('camera'))}</div><div class="opt" data-r="o-file"><div class="ic">🖼</div>${esc(t('gallery'))}</div><div class="opt" data-r="o-voice"><div class="ic">🎙</div>${esc(t('attachAudio'))}</div><button class="btn ghost" data-r="o-x">${esc(t('cancel'))}</button></div></div>`);
          $('o-x').onclick = closeLayer;
          $('ov').onclick = (e) => { if (e.target.dataset.r === 'ov') closeLayer(); };
          $('o-file').onclick = () => {
            closeLayer();
            const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/jpeg,image/png,image/webp';
            f.onchange = () => {
              const file = f.files[0]; if (!file) return;
              if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast(t('unsupported'), 4500); return; }
              if (file.size > 10 * 1024 * 1024) { toast('Photo must not exceed 10 MB.'); return; }
              const rd = new FileReader(); rd.onload = (ev) => shrinkImage(ev.target.result, setPending); rd.readAsDataURL(file);
            };
            f.click();
          };
          $('o-cam').onclick = openCamera;
          $('o-voice').onclick = async () => {
            closeLayer();
            if (!(await askConsent('voice'))) return;
            const f = document.createElement('input'); f.type = 'file';
            f.accept = 'audio/*,.mp3,.m4a,.wav,.ogg,.opus,.webm,.aac,.amr,.3gp';
            f.onchange = () => {
              const file = f.files[0]; if (!file) return;
              if (file.size > 15 * 1024 * 1024) { toast(t('audioTooLong')); return; }
              if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|wav|ogg|opus|webm|aac|amr|3gp)$/i.test(file.name)) { toast(t('unsupported'), 4500); return; }
              runTranscription(file, file.name);
            };
            f.click();
          };
        });

        async function acceptImageFile(file) {
          if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) { toast(t('unsupported'), 4500); return; }
          if (file.size > 10 * 1024 * 1024) { toast('Photo must not exceed 10 MB.'); return; }
          if (!(await askConsent('image'))) return;
          const rd = new FileReader(); rd.onload = (ev) => shrinkImage(ev.target.result, (d) => { setPending(d); toast(t('pasted'), 2500); }); rd.readAsDataURL(file);
        }
        $('input').addEventListener('paste', (e) => {
          const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];
          const it = items.find((i) => i.kind === 'file' && /^image\//.test(i.type));
          if (!it) return;                       // normal text paste is untouched
          e.preventDefault(); acceptImageFile(it.getAsFile());
        });
        root.addEventListener('dragover', (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault(); });
        root.addEventListener('drop', async (e) => {
          const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (!file) return;
          e.preventDefault();
          if (/^image\//.test(file.type)) acceptImageFile(file);
          else if (/^audio\//.test(file.type) || /\.(mp3|m4a|wav|ogg|opus|webm|aac)$/i.test(file.name)) {
            if (await askConsent('voice')) runTranscription(file, file.name);
          } else toast(t('unsupported'), 4500);
        });

        let camStream = null, camFacing = 'user';
        async function openCamera() {
          openLayer(`<div class="overlay"><div class="sheet" style="max-height:96%;overflow:hidden;padding-bottom:18px"><h3>${esc(t('camera'))}</h3>
            <video data-r="cam" autoplay playsinline muted style="aspect-ratio:auto;height:clamp(180px,46dvh,420px);margin-bottom:8px"></video>
            <p data-r="cam-err" style="margin:0 0 8px"></p>
            <button class="btn primary" data-r="cam-ok" disabled>${esc(t('capture'))}</button>
            <div style="display:flex;gap:8px;margin-top:8px"><button class="btn ghost" data-r="cam-flip" style="flex:0 0 64px;margin:0">⟲</button><button class="btn ghost" data-r="cam-x" style="flex:1;margin:0">${esc(t('cancel'))}</button></div></div></div>`);
          const stop = () => { if (camStream) { camStream.getTracks().forEach((x) => x.stop()); camStream = null; } };
          const start = async () => {
            stop();
            try {
              camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: camFacing, width: { ideal: 1280 }, height: { ideal: 1280 } } });
              $('cam').srcObject = camStream; $('cam-ok').disabled = false; $('cam-err').textContent = '';
            } catch (e) { $('cam-err').textContent = 'Camera unavailable (' + (e.name || 'error') + '). Open the page via http://127.0.0.1 or localhost, or choose from gallery.'; }
          };
          $('cam-x').onclick = () => { stop(); closeLayer(); };
          $('cam-flip').onclick = () => { camFacing = camFacing === 'user' ? 'environment' : 'user'; start(); };
          await start();
          $('cam-ok').onclick = () => {
            const v = $('cam'), c = document.createElement('canvas'); c.width = v.videoWidth || 720; c.height = v.videoHeight || 960;
            c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
            const shot = c.toDataURL('image/jpeg', 0.9); stop(); closeLayer(); shrinkImage(shot, setPending);
          };
        }

        // ============================================================ voice input (FE-4.2): free local Whisper on the backend
        // Records with MediaRecorder, uploads to /transcribe (Urdu + English), then sends the text.
        // Falls back to the browser's speech recognition only if the backend has no Whisper installed.
        let mediaRec = null, recStream = null, recChunks = [], recTimer = null, recording = false, transcribing = false, recAttach = false;
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null, listening = false;

        function micUI(on) { $('btn-mic').classList.toggle('rec', on); }
        function stopVoice() {
          clearTimeout(recTimer);
          if (mediaRec && recording) { try { mediaRec.stop(); } catch (e) { } }
          if (rec && listening) { try { rec.stop(); } catch (e) { } }
          recording = false; listening = false; micUI(false);
        }
        async function startRecording(attach) {
          recAttach = !!attach || !!pendingImg;     // with a photo waiting, the voice note is attached to it
          try {
            recStream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
          } catch (e) {
            console.error('Microphone error:', e);
            toast(e.name === 'NotFoundError' ? t('noMic') : t('micBlocked'), 4000); return;
          }
          const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
            .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
          mediaRec = new MediaRecorder(recStream, mime ? { mimeType: mime } : undefined);
          recChunks = [];
          mediaRec.ondataavailable = (e) => { if (e.data && e.data.size) recChunks.push(e.data); };
          mediaRec.onstop = onRecordingStop;
          mediaRec.start();
          recording = true; micUI(true); toast(t('listening'), 3000);
          recTimer = setTimeout(stopVoice, D.MAX_VOICE * 1000);
        }
        // Browser-side conversion to 16 kHz mono WAV: the server then needs no audio decoder at all.
        async function toWav16k(blob) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC || !window.OfflineAudioContext) return null;
          const ctx = new AC();
          try {
            const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
            const sr = 16000, len = Math.max(1, Math.ceil(buf.duration * sr));
            const off = new OfflineAudioContext(1, len, sr);
            const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
            const pcm = (await off.startRendering()).getChannelData(0);
            const wav = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(wav);
            const str = (o, x) => { for (let i = 0; i < x.length; i++) v.setUint8(o + i, x.charCodeAt(i)); };
            str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
            v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true);
            v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true);
            for (let i = 0; i < pcm.length; i++) { const x = Math.max(-1, Math.min(1, pcm[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
            return { blob: new Blob([wav], { type: 'audio/wav' }), seconds: buf.duration };
          } catch (e) { console.warn('Audio conversion failed, sending original:', e); return null; }
          finally { try { ctx.close(); } catch (e) { } }
        }

        // The recording is kept as a playable voice note; its transcript goes into the text box so it can be edited.
        async function runTranscription(blob, filename) {
          if (editingMessage) cancelEdit();
          transcribing = true; $('btn-mic').disabled = true; $('btn-mic').style.opacity = '.5';
          toast(t('transcribing'), 600000);
          try {
            const wav = await toWav16k(blob);
            if (wav && wav.seconds > 120) { toast(t('audioTooLong'), 4000); return; }
            const fd = new FormData();
            fd.append('audio', wav ? wav.blob : blob, wav ? 'voice.wav' : filename);
            fd.append('language', uiLang); fd.append('user_id', userId);
            const r = await apiFetch('/transcribe', { method: 'POST', body: fd });
            const old = root.querySelector('.toast'); if (old) old.remove();
            const said = (r.text || '').trim();
            if (!said) { toast(t('noSpeech')); return; }
            pendingVoice = { url: r.audio_url, src: mediaUrl(r.audio_url), meta: r.audio_meta };
            const cur = $('input').value.trim();
            setInput(cur ? cur + ' ' + said : said);
            renderPending(); $('input').focus();
            toast(r.low_confidence ? t('voiceLow') : t('voiceReview'), 5000);
          } catch (e) {
            console.error('Transcription failed:', e);
            toast(e.status ? e.message : t('backend'), 7000);
          } finally { transcribing = false; $('btn-mic').disabled = false; $('btn-mic').style.opacity = ''; }
        }

        async function onRecordingStop() {
          if (recStream) { recStream.getTracks().forEach((x) => x.stop()); recStream = null; }
          const type = (mediaRec && mediaRec.mimeType) || 'audio/webm';
          const blob = new Blob(recChunks, { type });
          if (blob.size < 2000) { toast(t('tooShort')); return; }
          const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
          await runTranscription(blob, 'voice.' + ext);
        }
        function browserVoice() {
          rec = new SR(); rec.lang = uiLang === 'ur' ? 'ur-PK' : 'en-US'; rec.interimResults = false; rec.continuous = false;
          rec.onresult = (e) => send(e.results[0][0].transcript, { voice: true });
          rec.onerror = (e) => toast('Voice: ' + e.error);
          rec.onend = () => { listening = false; micUI(false); };
          try { rec.start(); listening = true; micUI(true); toast(t('listening')); recTimer = setTimeout(stopVoice, D.MAX_VOICE * 1000); } catch (e) { toast(t('micBlocked')); }
        }
        $('btn-mic').addEventListener('click', async () => {
          if (recording || listening) { stopVoice(); return; }
          if (transcribing || isBusy()) return;
          if (!(await askConsent('voice'))) return;
          if (navigator.mediaDevices && window.MediaRecorder) startRecording(false);
          else if (SR) browserVoice();
          else toast(t('noVoice'));
        });

        // ============================================================ controls
        $('seg-lang').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => setLanguage(b.dataset.v)));
        function setLanguage(l) {
          uiLang = l === 'ur' ? 'ur' : 'en';
          $('seg-lang').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.v === uiLang));
          applyLang();
          if (activeId === null && $('chat').children.length <= 1 && !isBusy()) startDraft();
          const lastBot = Array.from(msgs.values()).filter((m) => m.role === 'bot').pop();
          renderChips(quickActions(lastBot ? lastBot.intent : null, chipLang()));
          if (host.onLanguageChange) host.onLanguageChange(uiLang);
        }
        $('btn-history').addEventListener('click', () => showHistory());

        async function loadThreads() {
          try {
            const data = await apiFetch(`/threads/${encodeURIComponent(userId)}`);
            threads = data.map((th) => ({ id: th.id, title: th.title, createdAt: Date.parse(th.createdAt), updatedAt: Date.parse(th.updatedAt) }));
            threadsLoaded = true;
          } catch (error) {
            console.error('Could not load conversations:', error);
            if (!threadsLoaded) toast(t('backend'), 5000);
          }
        }

        function init() {
          consent = store.get(kConsent()) || { voice: false, image: false };
          // Refreshing this tab keeps the chat you were in; a new browser or tab starts a fresh chat.
          const restore = sessGet();
          if (restore) activeId = restore;
          setLanguage(uiLang);
          if (restore) openThread(restore); else startDraft();
          loadThreads();                                        // in the background, never blocks the screen
        }

        init();
        return {
          setLanguage, newChat: newThread,
          withdrawConsent: (scope) => { consent[scope] = false; store.set(kConsent(), consent); if (scope === 'voice') { stopVoice(); pendingVoice = null; renderPending(); } if (scope === 'image') { pendingImg = null; renderPending(); } toast(t('withdrawn')); },
          sendText: (txt) => send(txt),
          destroy: () => { pollers.forEach((id) => clearInterval(id)); stopVoice(); if (camStream) camStream.getTracks().forEach((x) => x.stop()); container.innerHTML = ''; }
        };
      }

      function mount(container, host) { return mountImpl(container, host); }
      global.FitCheckModule4 = { mount, version: '2.0.0' };
    })(window);
