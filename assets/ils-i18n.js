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
"Status unavailable":{hi:"स्थिति उपलब्ध नहीं",hinglish:"Status available nahi",ur:"حیثیت دستیاب نہیں",bn:"অবস্থা উপলব্ধ নয়"}
};
function get(){return localStorage.getItem("ils-language")||localStorage.getItem("ils-home-lang")||"en-IN"}
function set(v){localStorage.setItem("ils-language",v);localStorage.setItem("ils-home-lang",v);apply(v);location.reload()}
function translateText(v,lang){
 if(lang==="en-IN")return null;
 const row=T[v.trim()]; if(!row)return null;
 return row[lang==="hi-IN"?"hi":lang]||null;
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
function inject(){
 if(document.querySelector("[data-ils-lang-select]")||document.querySelector("#language")){ const existing=document.querySelector("#language"); if(existing){existing.setAttribute("data-ils-lang-select",""); if(!existing.dataset.ilsLanguageBound){existing.dataset.ilsLanguageBound="1";existing.addEventListener("change",e=>set(e.target.value));}} return;}
 const host=document.querySelector(".navbar");
 if(!host)return;
 const s=document.createElement("select");
 s.className="ils-language-switcher";
 s.setAttribute("data-ils-lang-select","");
 s.setAttribute("aria-label","Website language");
 Object.entries(LANGS).forEach(([v,n])=>{const o=document.createElement("option");o.value=v;o.textContent=n;s.appendChild(o)});
 s.value=get();s.addEventListener("change",e=>set(e.target.value));
 const nav=host.querySelector(".navlinks");
 if(nav)nav.appendChild(s);else host.appendChild(s);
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
