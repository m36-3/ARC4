document.addEventListener("DOMContentLoaded", () => {

    /* تصحيح جوهري: كان هذا الملف يستخدم نفس مفتاح تخزين صفحة الوحدة
       ("educational_unit_2.2_progress") لكن بهيكل بيانات مختلف كلياً،
       ويستدعي saveProgress() فور التحميل — فيمحو completedIds الخاصة
       بالوحدة ويُفقد الطالب كل تقدمه عند فتح أي مقال.
       الحل: مفتاح مستقل للمقالات + تحديث مفتاح الوحدة بهيكله الصحيح. */
    const STORAGE_KEY = "research_articles_progress";
    const UNIT_STORAGE_KEY = "educational_unit_2.2_progress";

    /* خريطة المقال -> رقم النشاط المقابل في unit1.html
       (النشاط 2 يضم 012 و013، والنشاط 7 يضم 018 و019) */
    const ARTICLE_TO_ACTIVITY = {
        "article011.html": 1,
        "article012.html": 2,
        "article013.html": 2,
        "article014.html": 3,
        "article015.html": 4,
        "article016.html": 5,
        "article017.html": 6,
        "article018.html": 7,
        "article019.html": 7
    };

    /* تعليم النشاط المقابل كمكتمل داخل تخزين الوحدة دون المساس ببقية بياناتها */
    function markUnitActivityComplete(fileName) {
        const activityId = ARTICLE_TO_ACTIVITY[fileName];
        if (!activityId) return;
        try {
            let unitData = { currentActiveId: 1, completedIds: [] };
            const raw = localStorage.getItem(UNIT_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === "object") {
                    unitData.completedIds = Array.isArray(parsed.completedIds) ? parsed.completedIds : [];
                    unitData.currentActiveId = Number(parsed.currentActiveId) || 1;
                }
            }
            if (!unitData.completedIds.includes(activityId)) {
                unitData.completedIds.push(activityId);
            }
            unitData.currentActiveId = Math.max(unitData.currentActiveId, Math.min(activityId + 1, 8));
            localStorage.setItem(UNIT_STORAGE_KEY, JSON.stringify(unitData));
        } catch (error) {
            console.error("تعذّر تحديث تقدم الوحدة:", error);
        }
    }

    /* زر إنهاء المقال (العودة لفضاء الوحدة) + زر الدرس القادم:
       كلاهما يسجّل إكمال المقال قبل الانتقال. */
    const btnFinishArticle =
        document.getElementById("btn-finish-article") ||
        document.getElementById("btn-start-quiz");
    const btnNextLesson = document.getElementById("btn-next-lesson");


    const articlesSequence = [

        "UNIT01/article011.html",
        "UNIT01/article012.html",
        "UNIT01/article013.html",
        "UNIT01/article014.html",
        "UNIT01/article015.html",
        "UNIT01/article016.html",
        "UNIT01/article017.html",
        "UNIT01/article018.html",
        "UNIT01/article019.html"

    ];


    /*
    =====================================
    تحديد المقال الحالي
    =====================================
    */

    const currentFile =
        window.location.pathname
        .split("/")
        .pop()
        .toLowerCase();


    const currentArticle =
        articlesSequence.find(article =>
            article.toLowerCase().endsWith(currentFile)
        );


    if (!currentArticle) {

        console.error(
            "لم يتم العثور على المقال:",
            currentFile
        );

        return;

    }


    const currentIndex =
        articlesSequence.indexOf(currentArticle);



    const nextArticle =
        articlesSequence[currentIndex + 1]
        || currentArticle;



    /*
    =====================================
    تحميل التخزين
    =====================================
    */


    function loadProgress(){

        try{

            const saved =
                localStorage.getItem(STORAGE_KEY);


            if(saved){

                return JSON.parse(saved);

            }


        }catch(error){

            console.error(
                "خطأ قراءة التخزين",
                error
            );

        }



        return {

            currentActiveFile:
                articlesSequence[0],

            completedArticles: [],

            scrollPositions: {},

            bookmarks: []

        };

    }




    let progress = loadProgress();



    if(!Array.isArray(progress.completedArticles))
        progress.completedArticles=[];


    if(!progress.scrollPositions)
        progress.scrollPositions={};


    if(!progress.bookmarks)
        progress.bookmarks=[];



    /*
    =====================================
    حفظ التخزين
    =====================================
    */


    function saveProgress(){

        localStorage.setItem(

            STORAGE_KEY,

            JSON.stringify(progress)

        );


        console.log(
            "تم الحفظ:",
            progress
        );

    }



    // إنشاء التخزين أول مرة

    saveProgress();





    /*
    =====================================
    استرجاع مكان القراءة
    =====================================
    */


    const savedPosition =
        progress.scrollPositions[currentArticle];


    if(savedPosition){

        setTimeout(()=>{

            window.scrollTo({

                top:savedPosition,

                behavior:"instant"

            });


        },300);

    }





    /*
    =====================================
    حفظ مكان القراءة
    =====================================
    */


    let scrollTimer;


    window.addEventListener(
        "scroll",
        ()=>{


            clearTimeout(scrollTimer);


            scrollTimer=setTimeout(()=>{


                progress.scrollPositions[currentArticle]
                    =
                    window.scrollY;


                saveProgress();



            },500);



        }

    );





    /*
    =====================================
    إنهاء المقال
    =====================================
    */


    function finishArticle(){



        if(
            !progress.completedArticles.includes(
                currentArticle
            )
        ){

            progress.completedArticles.push(
                currentArticle
            );

        }



        progress.currentActiveFile =
            nextArticle;



        delete progress.scrollPositions[currentArticle];



        saveProgress();

        // مزامنة التقدم مع صفحة الوحدة وخريطة المستويات
        markUnitActivityComplete(currentFile);



    }






    /*
    =====================================
    زر الاختبار
    =====================================
    */


    function attachFinishNavigation(button){

        if(!button) return;

        button.addEventListener(
            "click",
            function(e){

                e.preventDefault();

                finishArticle();

                const link = this.getAttribute("href");

                setTimeout(()=>{

                    if(link) window.location.href = link;

                },100);

            }
        );

    }

    attachFinishNavigation(btnFinishArticle);
    attachFinishNavigation(btnNextLesson);





    /*
    =====================================
    حفظ العلامة Bookmark
    =====================================
    */


    /* إشعار بصري صغير (لم يكن هناك أي تأكيد للمستخدم عند الضغط) */
    let toastTimer = null;
    function showArticleToast(message){
        let toast = document.querySelector(".article-toast");
        if(!toast){
            toast = document.createElement("div");
            toast.className = "article-toast";
            toast.setAttribute("role", "status");
            toast.setAttribute("aria-live", "polite");
            document.body.appendChild(toast);
        }
        toast.textContent = message;
        requestAnimationFrame(()=> toast.classList.add("is-visible"));
        clearTimeout(toastTimer);
        toastTimer = setTimeout(()=> toast.classList.remove("is-visible"), 2200);
    }

    /* =====================================
       زر الحفظ — تصحيح
       كان يكتب في التخزين فقط بلا أي أثر بصري، ولا يسترجع حالته عند
       إعادة فتح الصفحة، فيبدو للمستخدم وكأنه لا يعمل إطلاقاً.
       ===================================== */
    const bookmarkBtn =
        document.getElementById("btn-bookmark");


    if(bookmarkBtn){

        const bookmarkIcon = bookmarkBtn.querySelector("i");

        const renderBookmarkState = () => {
            const saved = progress.bookmarks.includes(currentArticle);
            bookmarkBtn.classList.toggle("is-active", saved);
            bookmarkBtn.setAttribute("aria-pressed", saved ? "true" : "false");
            bookmarkBtn.title = saved ? "إزالة المقال من المحفوظات" : "حفظ المقال للمراجعة لاحقاً";
            if(bookmarkIcon){
                bookmarkIcon.className = saved ? "fas fa-bookmark" : "far fa-bookmark";
            }
        };

        // استرجاع الحالة المحفوظة عند فتح الصفحة
        renderBookmarkState();

        bookmarkBtn.addEventListener(
            "click",
            ()=>{

                const alreadySaved = progress.bookmarks.includes(currentArticle);

                if(!alreadySaved){
                    progress.bookmarks.push(currentArticle);
                }else{
                    progress.bookmarks =
                        progress.bookmarks.filter(
                            x=>x!==currentArticle
                        );
                }

                saveProgress();
                renderBookmarkState();
                showArticleToast(alreadySaved ? "تمت إزالة المقال من المحفوظات" : "تم حفظ المقال في المحفوظات");

            }

        );


    }


    /* =====================================
       زر الوضع الليلي — تصحيح
       كانت متغيرات [data-theme="dark"] معرّفة في ملف التنسيق، وزر التبديل
       موجوداً في الصفحة، لكن لم يكن هناك أي كود يربط بينهما إطلاقاً.
       ===================================== */
    const THEME_KEY = "research_reading_theme";
    const themeBtn = document.getElementById("btn-theme-toggle");

    function applyTheme(theme){
        const isDark = theme === "dark";
        document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");

        if(themeBtn){
            const icon = themeBtn.querySelector("i");
            if(icon) icon.className = isDark ? "fas fa-sun" : "fas fa-moon";
            themeBtn.title = isDark ? "العودة للوضع النهاري" : "تفعيل الوضع الليلي للقراءة";
            themeBtn.setAttribute("aria-pressed", isDark ? "true" : "false");
        }
    }

    function readStoredTheme(){
        try{
            return localStorage.getItem(THEME_KEY);
        }catch(err){
            return null;
        }
    }

    // تطبيق الوضع المحفوظ، أو تفضيل نظام المستخدم عند أول زيارة
    const storedTheme = readStoredTheme();
    if(storedTheme){
        applyTheme(storedTheme);
    }else{
        const prefersDark = window.matchMedia &&
            window.matchMedia("(prefers-color-scheme: dark)").matches;
        applyTheme(prefersDark ? "dark" : "light");
    }

    if(themeBtn){
        themeBtn.addEventListener("click", ()=>{
            const nowDark = document.documentElement.getAttribute("data-theme") !== "dark";
            applyTheme(nowDark ? "dark" : "light");
            try{
                localStorage.setItem(THEME_KEY, nowDark ? "dark" : "light");
            }catch(err){
                console.warn("تعذّر حفظ تفضيل الوضع الليلي:", err);
            }
            showArticleToast(nowDark ? "تم تفعيل الوضع الليلي" : "تم تفعيل الوضع النهاري");
        });
    }





    /*
    =====================================
    مشاركة الرابط
    =====================================
    */


    const shareBtn =
        document.getElementById("btn-share");


    if(shareBtn){


        shareBtn.addEventListener(
            "click",
            async ()=>{


                try{


                    await navigator.clipboard.writeText(
                        window.location.href
                    );


                    alert(
                        "تم نسخ رابط المقال"
                    );


                }catch{


                    console.log(
                        "تعذر النسخ"
                    );


                }


            }

        );


    }





    /*
    =====================================
    إعادة تحميل الحالة عند الرجوع
    =====================================
    */


    window.addEventListener(
        "pageshow",
        ()=>{

            progress =
                loadProgress();

        }

    );



});