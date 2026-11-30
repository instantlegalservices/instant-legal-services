/* ILS Global Language + Interface Layer
   Additive only: preserves page-specific functionality.
   Languages: English, Hindi, Hinglish, Urdu, Bengali.
*/
(function(){
"use strict";
const LANGS={
 "en-IN":"English","hi-IN":"हिन्दी","hinglish":"Hinglish","ur-IN":"اردو","bn-IN":"বাংলা"
};
const T={
"Home":{hi:"होम",hinglish:"Home",ur:"ہوم",bn:"হোম"},
"Find Advocate":{hi:"वकील खोजें",hinglish:"Advocate dhoondein",ur:"وکیل تلاش کریں",bn:"আইনজীবী খুঁজুন"},
"Judgments":{hi:"निर्णय",hinglish:"Judgments",ur:"فیصلے",bn:"রায়"},
"Law Guide":{hi:"कानून गाइड",hinglish:"Law Guide",ur:"قانون گائیڈ",bn:"আইন গাইড"},
"AI Assistant":{hi:"AI सहायक",hinglish:"AI Assistant",ur:"AI معاون",bn:"AI সহকারী"},
"About":{hi:"हमारे बारे में",hinglish:"About",ur:"ہمارے بارے میں",bn:"আমাদের সম্পর্কে"},
"FAQ":{hi:"सामान्य प्रश्न",hinglish:"FAQ",ur:"سوالات",bn:"প্রশ্নোত্তর"},
"Get Legal Help":{hi:"कानूनी मदद लें",hinglish:"Legal help lein",ur:"قانونی مدد لیں",bn:"আইনি সহায়তা নিন"},
"Legal Search":{hi:"कानूनी खोज",hinglish:"Legal Search",ur:"قانونی تلاش",bn:"আইনি অনুসন্ধান"},
"Free Tools":{hi:"मुफ़्त टूल्स",hinglish:"Free Tools",ur:"مفت ٹولز",bn:"ফ্রি টুলস"},
"Human Help":{hi:"मानवीय मदद",hinglish:"Human Help",ur:"انسانی مدد",bn:"মানব সহায়তা"},
"Advocates":{hi:"अधिवक्ता",hinglish:"Advocates",ur:"وکلاء",bn:"আইনজীবী"},
"Services":{hi:"सेवाएँ",hinglish:"Services",ur:"خدمات",bn:"সেবা"},
"Explore":{hi:"एक्सप्लोर करें",hinglish:"Explore",ur:"دریافت کریں",bn:"অন্বেষণ"},
"Search":{hi:"खोजें",hinglish:"Search",ur:"تلاش",bn:"অনুসন্ধান"},
"View":{hi:"देखें",hinglish:"View",ur:"دیکھیں",bn:"দেখুন"},
"Read more":{hi:"और पढ़ें",hinglish:"Aur padhein",ur:"مزید پڑھیں",bn:"আরও পড়ুন"},
"Open":{hi:"खोलें",hinglish:"Open",ur:"کھولیں",bn:"খুলুন"},
"Submit":{hi:"जमा करें",hinglish:"Submit",ur:"جمع کریں",bn:"জমা দিন"},
"Cancel":{hi:"रद्द करें",hinglish:"Cancel",ur:"منسوخ",bn:"বাতিল"},
"Back":{hi:"वापस",hinglish:"Back",ur:"واپس",bn:"ফিরে যান"},
"Next":{hi:"आगे",hinglish:"Next",ur:"اگلا",bn:"পরবর্তী"},
"Important":{hi:"महत्वपूर्ण",hinglish:"Important",ur:"اہم",bn:"গুরুত্বপূর্ণ"},
"General legal information only.":{hi:"केवल सामान्य कानूनी जानकारी।",hinglish:"Sirf general legal information.",ur:"صرف عمومی قانونی معلومات۔",bn:"শুধুমাত্র সাধারণ আইনি তথ্য।"},
"Legal information, research access and professional network coordination.":{hi:"कानूनी जानकारी, शोध सुविधा और पेशेवर नेटवर्क समन्वय।",hinglish:"Legal information, research access aur professional network coordination.",ur:"قانونی معلومات، تحقیق اور پیشہ ورانہ نیٹ ورک رابطہ۔",bn:"আইনি তথ্য, গবেষণা সুবিধা এবং পেশাদার নেটওয়ার্ক সমন্বয়।"},
"Install App":{hi:"ऐप इंस्टॉल करें",hinglish:"Install App",ur:"ایپ انسٹال کریں",bn:"অ্যাপ ইনস্টল করুন"},
"Client Account":{hi:"क्लाइंट अकाउंट",hinglish:"Client Account",ur:"کلائنٹ اکاؤنٹ",bn:"ক্লায়েন্ট অ্যাকাউন্ট"},
"Legal Assistance":{hi:"कानूनी सहायता",hinglish:"Legal Assistance",ur:"قانونی معاونت",bn:"আইনি সহায়তা"},
"Official portal":{hi:"सरकारी पोर्टल",hinglish:"Official portal",ur:"سرکاری پورٹل",bn:"সরকারি পোর্টাল"},
"View profile":{hi:"प्रोफ़ाइल देखें",hinglish:"Profile dekhein",ur:"پروفائل دیکھیں",bn:"প্রোফাইল দেখুন"},
"Ask ILS AI":{hi:"ILS AI से पूछें",hinglish:"ILS AI se poochhein",ur:"ILS AI سے پوچھیں",bn:"ILS AI-কে জিজ্ঞাসা করুন"},
"Search Verified Judgments":{hi:"सत्यापित निर्णय खोजें",hinglish:"Verified judgments search karein",ur:"مصدقہ فیصلے تلاش کریں",bn:"যাচাইকৃত রায় খুঁজুন"},
"Client Account":{hi:"क्लाइंट खाता",hinglish:"Client Account",ur:"کلائنٹ اکاؤنٹ",bn:"ক্লায়েন্ট অ্যাকাউন্ট"},
"Create an authenticated customer account or sign in to continue. Your account is separate from the public lead/client-access link.":{hi:"जारी रखने के लिए ग्राहक खाता बनाएँ या साइन इन करें। आपका खाता सार्वजनिक लीड/क्लाइंट एक्सेस लिंक से अलग है।",hinglish:"Customer account banayein ya sign in karein. Yeh public lead/client-access link se alag hai.",ur:"جاری رکھنے کے لیے صارف اکاؤنٹ بنائیں یا سائن اِن کریں۔",bn:"চালিয়ে যেতে গ্রাহক অ্যাকাউন্ট তৈরি করুন বা সাইন ইন করুন।"},
"Sign in":{hi:"साइन इन करें",hinglish:"Sign in karein",ur:"سائن اِن",bn:"সাইন ইন"},
"Create account":{hi:"खाता बनाएँ",hinglish:"Account banayein",ur:"اکاؤنٹ بنائیں",bn:"অ্যাকাউন্ট তৈরি করুন"},
"Create customer account":{hi:"ग्राहक खाता बनाएँ",hinglish:"Customer account banayein",ur:"صارف اکاؤنٹ بنائیں",bn:"গ্রাহক অ্যাকাউন্ট তৈরি করুন"},
"Full name":{hi:"पूरा नाम",hinglish:"Poora naam",ur:"پورا نام",bn:"পূর্ণ নাম"},
"Mobile number":{hi:"मोबाइल नंबर",hinglish:"Mobile number",ur:"موبائل نمبر",bn:"মোবাইল নম্বর"},
"Email":{hi:"ईमेल",hinglish:"Email",ur:"ای میل",bn:"ইমেল"},
"Password":{hi:"पासवर्ड",hinglish:"Password",ur:"پاس ورڈ",bn:"পাসওয়ার্ড"},
"Save contact details":{hi:"संपर्क विवरण सहेजें",hinglish:"Contact details save karein",ur:"رابطے کی تفصیلات محفوظ کریں",bn:"যোগাযোগের তথ্য সংরক্ষণ করুন"},
"Your ILS Client Workspace":{hi:"आपका ILS क्लाइंट कार्यक्षेत्र",hinglish:"Aapka ILS Client Workspace",ur:"آپ کا ILS کلائنٹ ورک اسپیس",bn:"আপনার ILS ক্লায়েন্ট ওয়ার্কস্পেস"},
"Workspace menu":{hi:"कार्यस्थल मेनू",hinglish:"Workspace menu",ur:"ورک اسپیس مینو",bn:"ওয়ার্কস্পেস মেনু"},
"Dashboard overview":{hi:"डैशबोर्ड सारांश",hinglish:"Dashboard overview",ur:"ڈیش بورڈ کا خلاصہ",bn:"ড্যাশবোর্ড সারাংশ"},
"My case & assigned advocate":{hi:"मेरा मामला और नियुक्त अधिवक्ता",hinglish:"Mera case aur assigned advocate",ur:"میرا مقدمہ اور مقرر وکیل",bn:"আমার মামলা ও নিয়োজিত আইনজীবী"},
"Explore services":{hi:"सेवाएँ देखें",hinglish:"Services explore karein",ur:"خدمات دیکھیں",bn:"সেবা দেখুন"},
"Account details":{hi:"खाता विवरण",hinglish:"Account details",ur:"اکاؤنٹ کی تفصیلات",bn:"অ্যাকাউন্টের বিবরণ"},
"My orders & payments":{hi:"मेरे ऑर्डर और भुगतान",hinglish:"Mere orders aur payments",ur:"میرے آرڈرز اور ادائیگیاں",bn:"আমার অর্ডার ও পেমেন্ট"},
"Notifications":{hi:"सूचनाएँ",hinglish:"Notifications",ur:"اطلاعات",bn:"বিজ্ঞপ্তি"},
"Welcome to your ILS dashboard":{hi:"आपके ILS डैशबोर्ड में स्वागत है",hinglish:"ILS dashboard mein aapka swagat hai",ur:"آپ کے ILS ڈیش بورڈ میں خوش آمدید",bn:"আপনার ILS ড্যাশবোর্ডে স্বাগতম"},
"Refresh":{hi:"रीफ्रेश करें",hinglish:"Refresh karein",ur:"ریفریش کریں",bn:"রিফ্রেশ"},
"Refresh services":{hi:"सेवाएँ रीफ्रेश करें",hinglish:"Services refresh karein",ur:"خدمات ریفریش کریں",bn:"সেবা রিফ্রেশ করুন"},
"Sign out":{hi:"साइन आउट करें",hinglish:"Sign out karein",ur:"سائن آؤٹ",bn:"সাইন আউট"},
"Ready.":{hi:"तैयार।",hinglish:"Ready.",ur:"تیار۔",bn:"প্রস্তুত।"},
"Loading available services…":{hi:"उपलब्ध सेवाएँ लोड हो रही हैं…",hinglish:"Available services load ho rahi hain…",ur:"دستیاب خدمات لوڈ ہو رہی ہیں…",bn:"উপলব্ধ সেবা লোড হচ্ছে…"},
"Loading your orders and payment status…":{hi:"आपके ऑर्डर और भुगतान की स्थिति लोड हो रही है…",hinglish:"Aapke orders aur payment status load ho rahe hain…",ur:"آپ کے آرڈرز اور ادائیگی کی صورتحال لوڈ ہو رہی ہے…",bn:"আপনার অর্ডার ও পেমেন্টের অবস্থা লোড হচ্ছে…"},
"Loading recent notifications…":{hi:"हाल की सूचनाएँ लोड हो रही हैं…",hinglish:"Recent notifications load ho rahi hain…",ur:"حالیہ اطلاعات لوڈ ہو رہی ہیں…",bn:"সাম্প্রতিক বিজ্ঞপ্তি লোড হচ্ছে…"},
"No notifications yet. New service updates will appear here.":{hi:"अभी कोई सूचना नहीं है। सेवा से जुड़े नए अपडेट यहाँ दिखाई देंगे।",hinglish:"Abhi notifications nahi hain. Service updates yahan dikhenge.",ur:"ابھی کوئی اطلاع نہیں۔ خدمات کی نئی اپ ڈیٹس یہاں دکھائی دیں گی۔",bn:"এখনও কোনো বিজ্ঞপ্তি নেই। নতুন পরিষেবা আপডেট এখানে দেখা যাবে।"},
"Notifications are temporarily unavailable. Your orders and payment information remain available.":{hi:"सूचनाएँ अभी उपलब्ध नहीं हैं। आपके ऑर्डर और भुगतान की जानकारी उपलब्ध है।",hinglish:"Notifications filhaal available nahi hain. Orders aur payment details available hain.",ur:"اطلاعات عارضی طور پر دستیاب نہیں۔ آپ کے آرڈرز اور ادائیگی کی معلومات دستیاب ہیں۔",bn:"বিজ্ঞপ্তি সাময়িকভাবে উপলব্ধ নয়। আপনার অর্ডার ও পেমেন্টের তথ্য উপলব্ধ রয়েছে।"},
"Loading your secure matter updates…":{hi:"आपके सुरक्षित मामले के अपडेट लोड हो रहे हैं…",hinglish:"Aapke secure matter updates load ho rahe hain…",ur:"آپ کے محفوظ مقدمے کی اپ ڈیٹس لوڈ ہو رہی ہیں…",bn:"আপনার সুরক্ষিত মামলার আপডেট লোড হচ্ছে…"},
"Matter workspace is temporarily unavailable. Please refresh or contact ILS support.":{hi:"मामले का कार्यक्षेत्र अभी उपलब्ध नहीं है। कृपया रीफ्रेश करें या ILS सहायता से संपर्क करें।",hinglish:"Matter workspace filhaal available nahi. Refresh karein ya ILS support se contact karein.",ur:"مقدمے کا ورک اسپیس عارضی طور پر دستیاب نہیں۔ ریفریش کریں یا ILS سپورٹ سے رابطہ کریں۔",bn:"মামলার ওয়ার্কস্পেস সাময়িকভাবে উপলব্ধ নয়। রিফ্রেশ করুন বা ILS সহায়তায় যোগাযোগ করুন।"},
"Service catalogue is being updated. You can still submit a request through Legal Assistance.":{hi:"सेवा सूची अपडेट की जा रही है। आप फिर भी कानूनी सहायता के माध्यम से अनुरोध भेज सकते हैं।",hinglish:"Service catalogue update ho rahi hai. Aap Legal Assistance se request bhej sakte hain.",ur:"خدمات کی فہرست اپ ڈیٹ ہو رہی ہے۔ آپ قانونی معاونت کے ذریعے درخواست بھیج سکتے ہیں۔",bn:"পরিষেবা তালিকা আপডেট হচ্ছে। আপনি এখনও আইনি সহায়তার মাধ্যমে অনুরোধ জমা দিতে পারেন।"},
"Service list is temporarily unavailable. Visit Legal Assistance to explore services.":{hi:"सेवाओं की सूची अभी उपलब्ध नहीं है। सेवाएँ देखने के लिए कानूनी सहायता पृष्ठ पर जाएँ।",hinglish:"Service list filhaal available nahi. Services dekhne ke liye Legal Assistance par jaayein.",ur:"خدمات کی فہرست عارضی طور پر دستیاب نہیں۔ خدمات دیکھنے کے لیے قانونی معاونت پر جائیں۔",bn:"পরিষেবা তালিকা সাময়িকভাবে উপলব্ধ নয়। পরিষেবা দেখতে Legal Assistance-এ যান।"},
"Full name and mobile number are required.":{hi:"पूरा नाम और मोबाइल नंबर आवश्यक हैं।",hinglish:"Poora naam aur mobile number zaroori hain.",ur:"پورا نام اور موبائل نمبر درکار ہیں۔",bn:"পূর্ণ নাম ও মোবাইল নম্বর আবশ্যক।"},
"Enter a valid mobile number.":{hi:"मान्य मोबाइल नंबर दर्ज करें।",hinglish:"Valid mobile number enter karein.",ur:"درست موبائل نمبر درج کریں۔",bn:"একটি বৈধ মোবাইল নম্বর লিখুন।"},
"Saving contact details…":{hi:"संपर्क विवरण सहेजे जा रहे हैं…",hinglish:"Contact details save ho rahi hain…",ur:"رابطے کی تفصیلات محفوظ کی جا رہی ہیں…",bn:"যোগাযোগের তথ্য সংরক্ষণ করা হচ্ছে…"},
"Contact details saved successfully.":{hi:"संपर्क विवरण सफलतापूर्वक सहेजे गए।",hinglish:"Contact details successfully save ho gayi hain.",ur:"رابطے کی تفصیلات کامیابی سے محفوظ ہو گئیں۔",bn:"যোগাযোগের তথ্য সফলভাবে সংরক্ষিত হয়েছে।"},
"No service orders yet. Explore the services above and submit an enquiry to start your first request.":{hi:"अभी कोई सेवा ऑर्डर नहीं है। अपनी पहली सेवा के लिए ऊपर सेवाएँ देखें और पूछताछ भेजें।",hinglish:"Abhi service orders nahi hain. Pehli request ke liye upar services explore karke enquiry bhejein.",ur:"ابھی کوئی سروس آرڈر نہیں۔ پہلی درخواست کے لیے اوپر خدمات دیکھیں اور استفسار جمع کریں۔",bn:"এখনও কোনো পরিষেবা অর্ডার নেই। প্রথম অনুরোধ শুরু করতে উপরের পরিষেবাগুলি দেখুন এবং অনুসন্ধান জমা দিন।"},
"Signed out successfully.":{hi:"आप सफलतापूर्वक साइन आउट हो गए हैं।",hinglish:"Successfully sign out ho gaye.",ur:"آپ کامیابی سے سائن آؤٹ ہو گئے ہیں۔",bn:"সফলভাবে সাইন আউট হয়েছে।"},
"Paid · Verified":{hi:"भुगतान हो गया · सत्यापित",hinglish:"Paid · Verified",ur:"ادائیگی مکمل · تصدیق شدہ",bn:"পরিশোধিত · যাচাইকৃত"},
"UPI proof submitted · Pending verification":{hi:"UPI भुगतान प्रमाण जमा · सत्यापन लंबित",hinglish:"UPI proof submit ho gaya · Verification pending",ur:"UPI ادائیگی کا ثبوت جمع · تصدیق زیر التوا",bn:"UPI প্রমাণ জমা হয়েছে · যাচাইকরণ অপেক্ষমাণ"},
"UPI proof rejected · Please contact ILS support":{hi:"UPI भुगतान प्रमाण अस्वीकृत · कृपया ILS सहायता से संपर्क करें",hinglish:"UPI proof reject hua · ILS support se contact karein",ur:"UPI ادائیگی کا ثبوت مسترد · ILS سپورٹ سے رابطہ کریں",bn:"UPI প্রমাণ বাতিল · ILS সহায়তায় যোগাযোগ করুন"},
"Payment pending":{hi:"भुगतान लंबित",hinglish:"Payment pending",ur:"ادائیگی زیر التوا",bn:"পেমেন্ট অপেক্ষমাণ"},
"Status unavailable":{hi:"स्थिति उपलब्ध नहीं",hinglish:"Status available nahi",ur:"حیثیت دستیاب نہیں",bn:"অবস্থা উপলব্ধ নয়"},
"Professional Login":{hi:"पेशेवर लॉगिन",hinglish:"Professional Login",ur:"پیشہ ورانہ لاگ اِن",bn:"পেশাদার লগইন"},
"Use the email and password created during ILS Network registration. Pending registrations can sign in to view their review status; restricted capabilities remain locked until approval where required.":{hi:"ILS नेटवर्क पंजीकरण के दौरान बनाया गया ईमेल और पासवर्ड उपयोग करें। लंबित पंजीकरण वाले लोग समीक्षा की स्थिति देख सकते हैं; जहाँ आवश्यक हो, स्वीकृति तक सीमित सुविधाएँ बंद रहेंगी।",hinglish:"ILS Network registration ke email aur password se sign in karein. Pending registration wale review status dekh sakte hain; approval tak restricted features band rahenge.",ur:"ILS نیٹ ورک رجسٹریشن کے دوران بنایا گیا ای میل اور پاس ورڈ استعمال کریں۔ زیرِ التوا رجسٹریشن والے جائزے کی صورتحال دیکھ سکتے ہیں؛ منظوری تک محدود سہولیات بند رہیں گی۔",bn:"ILS Network নিবন্ধনের সময় তৈরি ইমেল ও পাসওয়ার্ড ব্যবহার করুন। অপেক্ষমাণ নিবন্ধনকারীরা পর্যালোচনার অবস্থা দেখতে পারবেন; প্রয়োজনীয় অনুমোদন না হওয়া পর্যন্ত সীমাবদ্ধ সুবিধা বন্ধ থাকবে।"},
"Professional":{hi:"पेशेवर",hinglish:"Professional",ur:"پیشہ ور",bn:"পেশাদার"},
"Authenticated":{hi:"प्रमाणित लॉगिन",hinglish:"Authenticated",ur:"تصدیق شدہ",bn:"প্রমাণীকৃত"},
"Sign In":{hi:"साइन इन करें",hinglish:"Sign In",ur:"سائن اِن",bn:"সাইন ইন"},
"Forgot Password":{hi:"पासवर्ड भूल गए?",hinglish:"Password bhool gaye?",ur:"پاس ورڈ بھول گئے؟",bn:"পাসওয়ার্ড ভুলে গেছেন?"},
"Join ILS Network":{hi:"ILS नेटवर्क से जुड़ें",hinglish:"ILS Network join karein",ur:"ILS نیٹ ورک میں شامل ہوں",bn:"ILS Network-এ যোগ দিন"},
"Sign Out":{hi:"साइन आउट करें",hinglish:"Sign Out",ur:"سائن آؤٹ",bn:"সাইন আউট"},
"Recent professional work and account updates.":{hi:"हाल के पेशेवर कार्य और खाते से जुड़े अपडेट।",hinglish:"Recent professional work aur account updates.",ur:"حالیہ پیشہ ورانہ کام اور اکاؤنٹ اپ ڈیٹس۔",bn:"সাম্প্রতিক পেশাদার কাজ ও অ্যাকাউন্ট আপডেট।"},
"Profile & verification":{hi:"प्रोफ़ाइल और सत्यापन",hinglish:"Profile aur verification",ur:"پروفائل اور تصدیق",bn:"প্রোফাইল ও যাচাইকরণ"},
"Assigned Client Matters":{hi:"आवंटित क्लाइंट मामले",hinglish:"Assigned client matters",ur:"مختص کلائنٹ مقدمات",bn:"বরাদ্দকৃত ক্লায়েন্টের মামলা"},
"Loading assigned matters…":{hi:"आवंटित मामले लोड हो रहे हैं…",hinglish:"Assigned matters load ho rahe hain…",ur:"مختص مقدمات لوڈ ہو رہے ہیں…",bn:"বরাদ্দকৃত মামলা লোড হচ্ছে…"},
"Professional workspace":{hi:"पेशेवर कार्यक्षेत्र",hinglish:"Professional workspace",ur:"پیشہ ورانہ ورک اسپیس",bn:"পেশাদার ওয়ার্কস্পেস"},
"Legal Tools":{hi:"कानूनी टूल्स",hinglish:"Legal Tools",ur:"قانونی ٹولز",bn:"আইনি টুলস"},
"Professional Directory":{hi:"पेशेवर निर्देशिका",hinglish:"Professional Directory",ur:"پیشہ ورانہ ڈائریکٹری",bn:"পেশাদার ডিরেক্টরি"},
"Private professional access and network coordination.":{hi:"निजी पेशेवर पहुँच और नेटवर्क समन्वय।",hinglish:"Private professional access aur network coordination.",ur:"نجی پیشہ ورانہ رسائی اور نیٹ ورک رابطہ کاری۔",bn:"ব্যক্তিগত পেশাদার অ্যাক্সেস ও নেটওয়ার্ক সমন্বয়।"},
"Client Matter Portal":{hi:"क्लाइंट मामला पोर्टल",hinglish:"Client Matter Portal",ur:"کلائنٹ مقدمہ پورٹل",bn:"ক্লায়েন্ট মামলা পোর্টাল"},
"Private Client Access":{hi:"निजी क्लाइंट पहुँच",hinglish:"Private client access",ur:"نجی کلائنٹ رسائی",bn:"ব্যক্তিগত ক্লায়েন্ট অ্যাক্সেস"},
"Enter the mobile number registered for your ILS matter. Your private access link and mobile number are required to open the matter.":{hi:"अपने ILS मामले में पंजीकृत मोबाइल नंबर दर्ज करें। मामला खोलने के लिए निजी एक्सेस लिंक और मोबाइल नंबर आवश्यक हैं।",hinglish:"ILS matter mein registered mobile number daalein. Matter kholne ke liye private access link aur mobile number zaroori hain.",ur:"اپنے ILS مقدمے میں رجسٹرڈ موبائل نمبر درج کریں۔ مقدمہ کھولنے کے لیے نجی رسائی کا لنک اور موبائل نمبر ضروری ہیں۔",bn:"আপনার ILS মামলায় নিবন্ধিত মোবাইল নম্বর লিখুন। মামলা খুলতে ব্যক্তিগত অ্যাক্সেস লিংক ও মোবাইল নম্বর প্রয়োজন।"},
"Registered Mobile Number":{hi:"पंजीकृत मोबाइल नंबर",hinglish:"Registered mobile number",ur:"رجسٹرڈ موبائل نمبر",bn:"নিবন্ধিত মোবাইল নম্বর"},
"Open My Matter":{hi:"मेरा मामला खोलें",hinglish:"Mera matter kholein",ur:"میرا مقدمہ کھولیں",bn:"আমার মামলা খুলুন"},
"Chat":{hi:"चैट",hinglish:"Chat",ur:"چیٹ",bn:"চ্যাট"},
"Write a message to ILS / your assigned advocate…":{hi:"ILS / अपने नियुक्त अधिवक्ता को संदेश लिखें…",hinglish:"ILS / assigned advocate ko message likhein…",ur:"ILS / اپنے مقرر وکیل کو پیغام لکھیں…",bn:"ILS / আপনার নিয়োজিত আইনজীবীকে বার্তা লিখুন…"},
"Send Message":{hi:"संदेश भेजें",hinglish:"Message bhejein",ur:"پیغام بھیجیں",bn:"বার্তা পাঠান"},
"Work Progress":{hi:"कार्य प्रगति",hinglish:"Work progress",ur:"کام کی پیش رفت",bn:"কাজের অগ্রগতি"},
"Documents":{hi:"दस्तावेज़",hinglish:"Documents",ur:"دستاویزات",bn:"নথিপত্র"},
"Upload Document":{hi:"दस्तावेज़ अपलोड करें",hinglish:"Document upload karein",ur:"دستاویز اپ لوڈ کریں",bn:"নথি আপলোড করুন"},
"Maximum document size: 15 MB.":{hi:"दस्तावेज़ का अधिकतम आकार: 15 MB।",hinglish:"Maximum document size: 15 MB.",ur:"دستاویز کا زیادہ سے زیادہ سائز: 15 MB۔",bn:"নথির সর্বোচ্চ আকার: 15 MB।"},
"Loading recent notifications…":{hi:"हाल की सूचनाएँ लोड हो रही हैं…",hinglish:"Recent notifications load ho rahi hain…",ur:"حالیہ اطلاعات لوڈ ہو رہی ہیں…",bn:"সাম্প্রতিক বিজ্ঞপ্তি লোড হচ্ছে…"},
"No notifications yet. New assigned-work updates will appear here.":{hi:"अभी कोई सूचना नहीं है। आवंटित कार्य के नए अपडेट यहाँ दिखाई देंगे।",hinglish:"Abhi notifications nahi hain. Assigned work updates yahan dikhenge.",ur:"ابھی کوئی اطلاع نہیں۔ مختص کام کی نئی اپ ڈیٹس یہاں دکھائی دیں گی۔",bn:"এখনও কোনো বিজ্ঞপ্তি নেই। বরাদ্দকৃত কাজের নতুন আপডেট এখানে দেখা যাবে।"},
"Notifications are temporarily unavailable. Your professional workspace remains available.":{hi:"सूचनाएँ अभी उपलब्ध नहीं हैं। आपका पेशेवर कार्यक्षेत्र उपलब्ध रहेगा।",hinglish:"Notifications filhaal available nahi. Aapka professional workspace available rahega.",ur:"اطلاعات عارضی طور پر دستیاب نہیں۔ آپ کا پیشہ ورانہ ورک اسپیس دستیاب رہے گا۔",bn:"বিজ্ঞপ্তি সাময়িকভাবে উপলব্ধ নয়। আপনার পেশাদার ওয়ার্কস্পেস উপলব্ধ থাকবে।"},
"Refresh Matter Workspace":{hi:"मामले का कार्यक्षेत्र रीफ्रेश करें",hinglish:"Matter workspace refresh karein",ur:"مقدمے کا ورک اسپیس ریفریش کریں",bn:"মামলার ওয়ার্কস্পেস রিফ্রেশ করুন"},
"Mark as read":{hi:"पढ़ा हुआ चिह्नित करें",hinglish:"Mark as read",ur:"پڑھا ہوا نشان زد کریں",bn:"পঠিত হিসেবে চিহ্নিত করুন"},
"Could not update · Retry":{hi:"अपडेट नहीं हो सका · पुनः प्रयास करें",hinglish:"Update nahi hua · Retry karein",ur:"اپ ڈیٹ نہیں ہو سکا · دوبارہ کوشش کریں",bn:"আপডেট করা যায়নি · আবার চেষ্টা করুন"},
"Join ILS Network":{hi:"ILS नेटवर्क से जुड़ें",hinglish:"ILS Network join karein",ur:"ILS نیٹ ورک میں شامل ہوں",bn:"ILS Network-এ যোগ দিন"},
"Professional Network":{hi:"पेशेवर नेटवर्क",hinglish:"Professional Network",ur:"پیشہ ورانہ نیٹ ورک",bn:"পেশাদার নেটওয়ার্ক"},
"Submit your professional information for ILS review. Registration does not guarantee acceptance, endorsement or public listing. Any public information about an advocate must remain within the information permitted by Rule 36 of the Bar Council of India Rules and any applicable intimation or approval requirements.":{hi:"ILS समीक्षा के लिए अपनी पेशेवर जानकारी जमा करें। पंजीकरण से स्वीकृति, समर्थन या सार्वजनिक सूची में शामिल होना सुनिश्चित नहीं होता। अधिवक्ता की सार्वजनिक जानकारी बार काउंसिल ऑफ इंडिया नियमों के नियम 36 और लागू सूचना या स्वीकृति आवश्यकताओं के अनुरूप ही होनी चाहिए।",hinglish:"ILS review ke liye apni professional information submit karein. Registration se acceptance, endorsement ya public listing guaranteed nahi hoti. Advocate ki public information BCI Rule 36 ke mutabik honi chahiye.",ur:"ILS کے جائزے کے لیے اپنی پیشہ ورانہ معلومات جمع کریں۔ رجسٹریشن سے قبولیت، توثیق یا عوامی فہرست میں شمولیت کی ضمانت نہیں۔ وکیل کی عوامی معلومات BCI قواعد کے ضابطہ 36 اور متعلقہ تقاضوں کے مطابق ہونی چاہئیں۔",bn:"ILS পর্যালোচনার জন্য আপনার পেশাগত তথ্য জমা দিন। নিবন্ধন গ্রহণ, অনুমোদন বা প্রকাশ্য তালিকাভুক্তির নিশ্চয়তা দেয় না। আইনজীবীর প্রকাশ্য তথ্য BCI বিধির Rule 36 ও প্রযোজ্য অনুমোদনের শর্ত মেনে হতে হবে।"},
"Professional type:":{hi:"पेशेवर श्रेणी:",hinglish:"Professional type:",ur:"پیشہ ورانہ قسم:",bn:"পেশাগত ধরন:"},
"Choose / change":{hi:"चुनें / बदलें",hinglish:"Choose / change",ur:"منتخب کریں / تبدیل کریں",bn:"নির্বাচন / পরিবর্তন"},
"Select your professional category.":{hi:"अपनी पेशेवर श्रेणी चुनें।",hinglish:"Apni professional category choose karein.",ur:"اپنی پیشہ ورانہ قسم منتخب کریں۔",bn:"আপনার পেশাগত বিভাগ নির্বাচন করুন।"},
"Advocate Name":{hi:"अधिवक्ता का नाम",hinglish:"Advocate Name",ur:"وکیل کا نام",bn:"আইনজীবীর নাম"},
"Mobile Number":{hi:"मोबाइल नंबर",hinglish:"Mobile Number",ur:"موبائل نمبر",bn:"মোবাইল নম্বর"},
"Enrollment Number":{hi:"नामांकन संख्या",hinglish:"Enrollment Number",ur:"اندراج نمبر",bn:"নিবন্ধন নম্বর"},
"Enrollment Year":{hi:"नामांकन वर्ष",hinglish:"Enrollment Year",ur:"اندراج کا سال",bn:"নিবন্ধনের বছর"},
"State Bar Council":{hi:"राज्य बार काउंसिल",hinglish:"State Bar Council",ur:"ریاستی بار کونسل",bn:"রাজ্য বার কাউন্সিল"},
"Profile Photo":{hi:"प्रोफ़ाइल फोटो",hinglish:"Profile Photo",ur:"پروفائل تصویر",bn:"প্রোফাইল ছবি"},
"Take Photo":{hi:"फोटो लें",hinglish:"Take Photo",ur:"تصویر لیں",bn:"ছবি তুলুন"},
"Choose from Gallery":{hi:"गैलरी से चुनें",hinglish:"Gallery se choose karein",ur:"گیلری سے منتخب کریں",bn:"গ্যালারি থেকে নির্বাচন করুন"},
"Practising State / UT":{hi:"प्रैक्टिस का राज्य / केंद्रशासित प्रदेश",hinglish:"Practising State / UT",ur:"پریکٹس کی ریاست / یونین ٹیریٹری",bn:"অনুশীলনের রাজ্য / কেন্দ্রশাসিত অঞ্চল"},
"Select State / UT":{hi:"राज्य / केंद्रशासित प्रदेश चुनें",hinglish:"State / UT choose karein",ur:"ریاست / یونین ٹیریٹری منتخب کریں",bn:"রাজ্য / কেন্দ্রশাসিত অঞ্চল নির্বাচন করুন"},
"District":{hi:"जिला",hinglish:"District",ur:"ضلع",bn:"জেলা"},
"Select State first":{hi:"पहले राज्य चुनें",hinglish:"Pehle state choose karein",ur:"پہلے ریاست منتخب کریں",bn:"প্রথমে রাজ্য নির্বাচন করুন"},
"Court / Jurisdiction":{hi:"न्यायालय / क्षेत्राधिकार",hinglish:"Court / Jurisdiction",ur:"عدالت / دائرۂ اختیار",bn:"আদালত / এখতিয়ার"},
"Click to open and choose 1–2 courts.":{hi:"खोलने के लिए क्लिक करें और 1–2 न्यायालय चुनें।",hinglish:"Click karke 1–2 courts choose karein.",ur:"کھولنے کے لیے کلک کریں اور 1–2 عدالتیں منتخب کریں۔",bn:"খুলতে ক্লিক করুন এবং ১–২টি আদালত নির্বাচন করুন।"},
"Only JPG, PNG or WebP images are allowed.":{hi:"केवल JPG, PNG या WebP चित्र स्वीकार्य हैं।",hinglish:"Sirf JPG, PNG ya WebP images allowed hain.",ur:"صرف JPG، PNG یا WebP تصاویر کی اجازت ہے۔",bn:"শুধুমাত্র JPG, PNG বা WebP ছবি গ্রহণযোগ্য।"},
"Photo must be 2 MB or smaller.":{hi:"फोटो 2 MB या उससे कम होना चाहिए।",hinglish:"Photo 2 MB ya usse chhota hona chahiye.",ur:"تصویر 2 MB یا اس سے کم ہونی چاہیے۔",bn:"ছবির আকার ২ MB বা কম হতে হবে।"},
"Photo selected successfully.":{hi:"फोटो सफलतापूर्वक चुन लिया गया।",hinglish:"Photo successfully select ho gaya.",ur:"تصویر کامیابی سے منتخب ہو گئی۔",bn:"ছবি সফলভাবে নির্বাচন করা হয়েছে।"},
"District list not available":{hi:"जिलों की सूची उपलब्ध नहीं है",hinglish:"District list available nahi hai",ur:"اضلاع کی فہرست دستیاب نہیں",bn:"জেলার তালিকা উপলব্ধ নয়"},
"Unable to read the selected photo. Please choose it again.":{hi:"चुनी गई फोटो पढ़ी नहीं जा सकी। कृपया दोबारा चुनें।",hinglish:"Selected photo read nahi ho paya. Dobara choose karein.",ur:"منتخب کردہ تصویر پڑھی نہیں جا سکی۔ دوبارہ منتخب کریں۔",bn:"নির্বাচিত ছবি পড়া যায়নি। আবার নির্বাচন করুন।"},
"Creating secure login and submitting…":{hi:"सुरक्षित लॉगिन बनाया जा रहा है और पंजीकरण जमा हो रहा है…",hinglish:"Secure login ban raha hai aur registration submit ho raha hai…",ur:"محفوظ لاگ اِن بنایا جا رہا ہے اور رجسٹریشن جمع ہو رہی ہے…",bn:"নিরাপদ লগইন তৈরি ও নিবন্ধন জমা হচ্ছে…"},
"Submitting registration…":{hi:"पंजीकरण जमा किया जा रहा है…",hinglish:"Registration submit ho raha hai…",ur:"رجسٹریشن جمع ہو رہی ہے…",bn:"নিবন্ধন জমা হচ্ছে…"},
"JPG, PNG or WebP · Maximum 2 MB":{hi:"JPG, PNG या WebP · अधिकतम 2 MB",hinglish:"JPG, PNG ya WebP · Maximum 2 MB",ur:"JPG، PNG یا WebP · زیادہ سے زیادہ 2 MB",bn:"JPG, PNG বা WebP · সর্বোচ্চ ২ MB"},
"Judgment Research":{hi:"निर्णय अनुसंधान",hinglish:"Judgment Research",ur:"فیصلے کی تحقیق",bn:"রায় গবেষণা"},
"Verified Legal Research":{hi:"सत्यापित कानूनी अनुसंधान",hinglish:"Verified Legal Research",ur:"مصدقہ قانونی تحقیق",bn:"যাচাইকৃত আইনি গবেষণা"},
"Loading verified judgment details…":{hi:"सत्यापित निर्णय का विवरण लोड हो रहा है…",hinglish:"Verified judgment details load ho rahi hain…",ur:"مصدقہ فیصلے کی تفصیلات لوڈ ہو رہی ہیں…",bn:"যাচাইকৃত রায়ের বিবরণ লোড হচ্ছে…"},
"Loading…":{hi:"लोड हो रहा है…",hinglish:"Loading…",ur:"لوڈ ہو رہا ہے…",bn:"লোড হচ্ছে…"},
"Related Indian Law Sections":{hi:"संबंधित भारतीय कानून की धाराएँ",hinglish:"Related Indian Law Sections",ur:"متعلقہ بھارتی قانونی دفعات",bn:"সম্পর্কিত ভারতীয় আইনের ধারা"},
"Section pages provide research context and link back to the official statutory source.":{hi:"धारा पृष्ठ अनुसंधान संदर्भ देते हैं और आधिकारिक वैधानिक स्रोत से जोड़ते हैं।",hinglish:"Section pages research context dete hain aur official statutory source se link karte hain.",ur:"دفعات کے صفحات تحقیقی تناظر فراہم کرتے ہیں اور سرکاری قانونی ماخذ سے منسلک کرتے ہیں۔",bn:"ধারা পৃষ্ঠাগুলি গবেষণার প্রেক্ষাপট দেয় এবং সরকারি আইনি উৎসের সঙ্গে সংযুক্ত করে।"},
"Judgment not specified":{hi:"निर्णय निर्दिष्ट नहीं है",hinglish:"Judgment specify nahi kiya gaya",ur:"فیصلہ متعین نہیں",bn:"রায় নির্দিষ্ট করা হয়নি"},
"Open a verified judgment from the Indian Judgments page.":{hi:"भारतीय निर्णय पृष्ठ से कोई सत्यापित निर्णय खोलें।",hinglish:"Indian Judgments page se verified judgment kholein.",ur:"بھارتی فیصلوں کے صفحے سے مصدقہ فیصلہ کھولیں۔",bn:"ভারতীয় রায় পৃষ্ঠা থেকে একটি যাচাইকৃত রায় খুলুন।"},
"Back to Judgments":{hi:"निर्णयों पर वापस जाएँ",hinglish:"Judgments par wapas jaayein",ur:"فیصلوں پر واپس جائیں",bn:"রায়ে ফিরে যান"},
"Verified judgment not available":{hi:"सत्यापित निर्णय उपलब्ध नहीं है",hinglish:"Verified judgment available nahi hai",ur:"مصدقہ فیصلہ دستیاب نہیں",bn:"যাচাইকৃত রায় উপলব্ধ নয়"},
"This judgment is not currently available for public verified research.":{hi:"यह निर्णय फिलहाल सार्वजनिक सत्यापित अनुसंधान के लिए उपलब्ध नहीं है।",hinglish:"Yeh judgment abhi public verified research ke liye available nahi hai.",ur:"یہ فیصلہ فی الحال عوامی مصدقہ تحقیق کے لیے دستیاب نہیں۔",bn:"এই রায়টি বর্তমানে সর্বসাধারণের যাচাইকৃত গবেষণার জন্য উপলব্ধ নয়।"},
"Summary":{hi:"सारांश",hinglish:"Summary",ur:"خلاصہ",bn:"সারাংশ"},
"Key legal issues":{hi:"मुख्य कानूनी मुद्दे",hinglish:"Key legal issues",ur:"اہم قانونی نکات",bn:"মূল আইনি বিষয়"},
"Legal principle":{hi:"कानूनी सिद्धांत",hinglish:"Legal principle",ur:"قانونی اصول",bn:"আইনি নীতি"},
"Important precedents":{hi:"महत्वपूर्ण पूर्वनिर्णय",hinglish:"Important precedents",ur:"اہم نظائر",bn:"গুরুত্বপূর্ণ নজির"},
"Final decision":{hi:"अंतिम निर्णय",hinglish:"Final decision",ur:"حتمی فیصلہ",bn:"চূড়ান্ত সিদ্ধান্ত"},
"Practical significance":{hi:"व्यावहारिक महत्व",hinglish:"Practical significance",ur:"عملی اہمیت",bn:"ব্যবহারিক গুরুত্ব"},
"Get Help":{hi:"सहायता प्राप्त करें",hinglish:"Help lein",ur:"مدد حاصل کریں",bn:"সহায়তা পান"},
"Official Route Guidance & Digital Assistance":{hi:"सरकारी प्रक्रिया मार्गदर्शन और डिजिटल सहायता",hinglish:"Official route guidance aur digital assistance",ur:"سرکاری طریقۂ کار کی رہنمائی اور ڈیجیٹل معاونت",bn:"সরকারি প্রক্রিয়ার নির্দেশনা ও ডিজিটাল সহায়তা"},
"Open official portal":{hi:"आधिकारिक पोर्टल खोलें",hinglish:"Official portal kholein",ur:"سرکاری پورٹل کھولیں",bn:"সরকারি পোর্টাল খুলুন"},
"Continue to payment":{hi:"भुगतान के लिए आगे बढ़ें",hinglish:"Payment ke liye aage badhein",ur:"ادائیگی جاری رکھیں",bn:"পেমেন্টে এগিয়ে যান"},
"Sign in / Create customer account":{hi:"साइन इन करें / ग्राहक खाता बनाएँ",hinglish:"Sign in karein / customer account banayein",ur:"سائن اِن / صارف اکاؤنٹ بنائیں",bn:"সাইন ইন / গ্রাহক অ্যাকাউন্ট তৈরি করুন"},
"Paid options require an authenticated ILS customer session. The official free route remains available without paying ILS.":{hi:"भुगतान वाले विकल्पों के लिए ILS ग्राहक खाते में साइन इन होना आवश्यक है। आधिकारिक निःशुल्क प्रक्रिया ILS को भुगतान किए बिना उपलब्ध है।",hinglish:"Paid options ke liye ILS customer account mein sign in zaroori hai. Official free route bina ILS payment ke available hai.",ur:"ادائیگی والے اختیارات کے لیے ILS صارف اکاؤنٹ میں سائن اِن ضروری ہے۔ سرکاری مفت طریقہ ILS کو ادائیگی کے بغیر دستیاب ہے۔",bn:"পেইড বিকল্পের জন্য ILS গ্রাহক অ্যাকাউন্টে সাইন ইন করতে হবে। সরকারি বিনামূল্যের প্রক্রিয়া ILS-কে অর্থ প্রদান ছাড়াই উপলব্ধ।"},
"Legal Assistance":{hi:"कानूनी सहायता",hinglish:"Legal Assistance",ur:"قانونی معاونت",bn:"আইনি সহায়তা"},
"Submit a Legal Requirement":{hi:"कानूनी आवश्यकता भेजें",hinglish:"Legal requirement submit karein",ur:"قانونی ضرورت جمع کریں",bn:"আইনি প্রয়োজন জমা দিন"},
"Share the basic details below. ILS will review your request and clarify the scope and applicable fee before any work begins.":{hi:"नीचे मूल विवरण दें। ILS आपके अनुरोध की समीक्षा करेगा और काम शुरू होने से पहले कार्यक्षेत्र तथा लागू शुल्क स्पष्ट करेगा।",hinglish:"Neeche basic details dein. ILS request review karke kaam shuru hone se pehle scope aur applicable fee clear karega.",ur:"ذیل میں بنیادی تفصیلات دیں۔ ILS آپ کی درخواست کا جائزہ لے گا اور کام شروع ہونے سے پہلے دائرۂ کار اور قابلِ اطلاق فیس واضح کرے گا۔",bn:"নিচে প্রাথমিক তথ্য দিন। ILS আপনার অনুরোধ পর্যালোচনা করবে এবং কাজ শুরুর আগে পরিধি ও প্রযোজ্য ফি জানাবে।"},
"Creating your secure service order…":{hi:"आपका सुरक्षित सेवा ऑर्डर बनाया जा रहा है…",hinglish:"Aapka secure service order banaya ja raha hai…",ur:"آپ کا محفوظ سروس آرڈر بنایا جا رہا ہے…",bn:"আপনার নিরাপদ পরিষেবা অর্ডার তৈরি হচ্ছে…"},
"Payment verified. Order: ":{hi:"भुगतान सत्यापित। ऑर्डर: ",hinglish:"Payment verified. Order: ",ur:"ادائیگی کی تصدیق ہو گئی۔ آرڈر: ",bn:"পেমেন্ট যাচাই হয়েছে। অর্ডার: "},
"Your saved checkout marker could not be read. Please review your details and try again.":{hi:"आपके सहेजे गए चेकआउट संकेत को पढ़ा नहीं जा सका। कृपया विवरण जाँचकर फिर प्रयास करें।",hinglish:"Saved checkout marker read nahi hua. Details check karke phir try karein.",ur:"آپ کے محفوظ چیک آؤٹ مارکر کو پڑھا نہیں جا سکا۔ تفصیلات دیکھ کر دوبارہ کوشش کریں۔",bn:"সংরক্ষিত চেকআউট চিহ্ন পড়া যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।"},
"Submitting…":{hi:"जमा किया जा रहा है…",hinglish:"Submit ho raha hai…",ur:"جمع کیا جا رہا ہے…",bn:"জমা হচ্ছে…"},
"Please enter a valid 10-digit mobile number.":{hi:"कृपया मान्य 10 अंकों का मोबाइल नंबर दर्ज करें।",hinglish:"Valid 10-digit mobile number enter karein.",ur:"براہِ کرم درست 10 ہندسوں کا موبائل نمبر درج کریں۔",bn:"একটি বৈধ ১০ সংখ্যার মোবাইল নম্বর লিখুন।"},
"Enquiry saved. Preparing your ₹299 initial enquiry payment…":{hi:"पूछताछ सहेज ली गई। आपका ₹299 प्रारंभिक पूछताछ भुगतान तैयार किया जा रहा है…",hinglish:"Enquiry save ho gayi. ₹299 initial enquiry payment prepare ho raha hai…",ur:"استفسار محفوظ ہو گیا۔ ₹299 ابتدائی استفسار کی ادائیگی تیار کی جا رہی ہے…",bn:"অনুসন্ধান সংরক্ষিত হয়েছে। ₹299 প্রাথমিক অনুসন্ধান পেমেন্ট প্রস্তুত হচ্ছে…"},
"Requirement submitted successfully. Please retain your details for follow-up.":{hi:"आवश्यकता सफलतापूर्वक जमा हो गई। आगे की कार्रवाई के लिए अपना विवरण सुरक्षित रखें।",hinglish:"Requirement successfully submit ho gayi. Follow-up ke liye details sambhal kar rakhein.",ur:"ضرورت کامیابی سے جمع ہو گئی۔ فالو اَپ کے لیے اپنی تفصیلات محفوظ رکھیں۔",bn:"প্রয়োজন সফলভাবে জমা হয়েছে। পরবর্তী যোগাযোগের জন্য তথ্য সংরক্ষণ করুন।"},
"Unable to submit right now: ":{hi:"अभी जमा नहीं किया जा सका: ",hinglish:"Abhi submit nahi ho saka: ",ur:"فی الحال جمع نہیں کیا جا سکا: ",bn:"এখন জমা দেওয়া যাচ্ছে না: "},
"Please enter a valid 10-digit mobile number.":{hi:"कृपया मान्य 10 अंकों का मोबाइल नंबर दर्ज करें।",hinglish:"Valid 10-digit mobile number enter karein.",ur:"براہِ کرم درست 10 ہندسوں کا موبائل نمبر درج کریں۔",bn:"একটি বৈধ ১০ সংখ্যার মোবাইল নম্বর লিখুন।"},
"Name":{hi:"नाम",hinglish:"Naam",ur:"نام",bn:"নাম"},
"10-digit mobile":{hi:"10 अंकों का मोबाइल नंबर",hinglish:"10-digit mobile",ur:"10 ہندسوں کا موبائل نمبر",bn:"১০ সংখ্যার মোবাইল"},
"District / City":{hi:"जिला / शहर",hinglish:"District / City",ur:"ضلع / شہر",bn:"জেলা / শহর"},
"Legal matter":{hi:"कानूनी मामला",hinglish:"Legal matter",ur:"قانونی معاملہ",bn:"আইনি বিষয়"},
"Brief requirement":{hi:"संक्षिप्त आवश्यकता",hinglish:"Brief requirement",ur:"مختصر ضرورت",bn:"সংক্ষিপ্ত প্রয়োজন"},
"Continue":{hi:"आगे बढ़ें",hinglish:"Continue",ur:"جاری رکھیں",bn:"এগিয়ে যান"}
};
function get(){return localStorage.getItem("ils-language")||localStorage.getItem("ils-home-lang")||"en-IN"}
function set(v){localStorage.setItem("ils-language",v);localStorage.setItem("ils-home-lang",v);apply(v);location.reload()}
function translateText(v,lang){
 if(lang==="en-IN")return null;
 const row=T[v.trim()]; if(!row)return null;
 const key=({"hi-IN":"hi","ur-IN":"ur","bn-IN":"bn","hinglish":"hinglish"})[lang]||lang;
 return row[key]||null;
}
function apply(lang){
 document.documentElement.lang=lang==="hinglish"?"en-IN":lang;
 document.documentElement.dir=lang==="ur-IN"?"rtl":"ltr";
 document.querySelectorAll("[data-ils-original]").forEach(el=>{
   const original=el.getAttribute("data-ils-original");
   const translated=translateText(original,lang);
   const output=translated || (lang==="en-IN"?original:null);
   if(output && el.textContent!==output)el.textContent=output;
   if(output)el.setAttribute("data-ils-rendered",output);
 });
 document.querySelectorAll("[data-ils-lang-select]").forEach(s=>s.value=lang);
}
function mark(root=document){
 const scope=root===document?document.body:root;
 if(!scope)return;
 const candidates=[];
 if(scope.nodeType===1 && scope.matches && scope.matches("body *:not(script):not(style):not(option):not(input):not(textarea):not(select)"))candidates.push(scope);
 if(scope.querySelectorAll)candidates.push(...scope.querySelectorAll("body *:not(script):not(style):not(option):not(input):not(textarea):not(select)"));
 candidates.forEach(el=>{
   if(el.children.length===0 && !el.closest("script,style,option,input,textarea,select,[contenteditable='true'],[data-ils-user-content]")){
     const current=el.textContent.trim();
     const previousRendered=el.getAttribute("data-ils-rendered");
     if(current && current.length<120 && T[current] && !el.hasAttribute("data-ils-original")){
       el.setAttribute("data-ils-original",current);
     }else if(current && previousRendered && current!==previousRendered && current.length<120 && T[current]){
       el.setAttribute("data-ils-original",current);
     }
   }
 });
}
function observeDynamicContent(){
 if(window.__ilsI18nObserver || !document.body || !("MutationObserver" in window))return;
 window.__ilsI18nObserver=new MutationObserver(records=>{
   const lang=get();
   records.forEach(record=>{
     const targets=[];
     if(record.target?.nodeType===1)targets.push(record.target);
     record.addedNodes.forEach(node=>{if(node.nodeType===1)targets.push(node);});
     targets.forEach(node=>{
       mark(node);
       if(lang!=="en-IN"){
         const candidates=[];
         if(node.matches?.("[data-ils-original]"))candidates.push(node);
         node.querySelectorAll?.("[data-ils-original]").forEach(el=>candidates.push(el));
         candidates.forEach(el=>{
           const translated=translateText(el.getAttribute("data-ils-original"),lang);
           if(translated && el.textContent!==translated)el.textContent=translated;
           if(translated)el.setAttribute("data-ils-rendered",translated);
         });
       }
     });
   });
 });
 window.__ilsI18nObserver.observe(document.body,{childList:true,subtree:true});
}
function bindSelectors(){
 document.querySelectorAll("[data-ils-lang-select]").forEach(s=>{
   if(s.id==="language" || s.dataset.ilsLanguageBound==="1")return;
   s.dataset.ilsLanguageBound="1";
   s.addEventListener("change",e=>set(e.target.value));
 });
}
function inject(){
 if(document.querySelector("[data-ils-lang-select]")||document.querySelector("#language")){
   const existing=document.querySelector("#language");
   if(existing)existing.setAttribute("data-ils-lang-select","");
   bindSelectors();
   return;
 }
 const host=document.querySelector(".navbar");
 if(!host)return;
 const s=document.createElement("select");
 s.className="ils-language-switcher";
 s.setAttribute("data-ils-lang-select","");
 s.setAttribute("aria-label","Website language");
 Object.entries(LANGS).forEach(([v,n])=>{const o=document.createElement("option");o.value=v;o.textContent=n;s.appendChild(o)});
 s.value=get();
 const nav=host.querySelector(".navlinks");
 if(nav)nav.appendChild(s);else host.appendChild(s);
 bindSelectors();
}
function motion(){
 const reduce=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 if(reduce)return;
 const items=document.querySelectorAll(".card,.feature-card,.dcard,.panel,.page-hero,.notice,.tool-card");
 items.forEach((el,i)=>{el.classList.add("ils-reveal");el.style.setProperty("--ils-delay",(Math.min(i,8)*45)+"ms");});
 if("IntersectionObserver" in window){
   const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("ils-visible");io.unobserve(e.target)}}),{threshold:.08});
   items.forEach(el=>io.observe(el));
 }else items.forEach(el=>el.classList.add("ils-visible"));
}
function premiumMotion(){
 const reduce=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 document.body.classList.add("ils-enhanced-ui");
 if(reduce)return;
 if(!document.querySelector(".ils-scroll-progress")){
   const bar=document.createElement("div");bar.className="ils-scroll-progress";bar.setAttribute("aria-hidden","true");document.body.appendChild(bar);
   const update=()=>{const d=document.documentElement,h=d.scrollHeight-d.clientHeight;bar.style.width=(h>0?(window.scrollY/h)*100:0)+"%"}; 
   window.addEventListener("scroll",update,{passive:true});window.addEventListener("resize",update,{passive:true});update();
 }
 if(!document.querySelector(".ils-page-glow") && window.matchMedia("(pointer:fine)").matches){
   const glow=document.createElement("div");glow.className="ils-page-glow";glow.setAttribute("aria-hidden","true");document.body.appendChild(glow);
   let raf=0;
   window.addEventListener("pointermove",e=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{glow.style.left=e.clientX+"px";glow.style.top=e.clientY+"px";glow.style.opacity=".8"})},{passive:true});
   window.addEventListener("pointerleave",()=>{glow.style.opacity="0"},{passive:true});
 }
}
function boot(){mark();inject();apply(get());observeDynamicContent(); const home=document.querySelector("#language"); if(home) home.value=get(); motion(); premiumMotion();}
window.ILSLanguage={get,set,apply,LANGS};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
