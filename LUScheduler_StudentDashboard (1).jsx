import { useState } from "react";
import {
  ChevronLeft, ChevronRight,
  LayoutDashboard, BookOpen, CalendarDays, ClipboardCheck,
  Bell, Star, Sun, Moon, Globe, Search,
  Download, Clock, MapPin, AlertTriangle,
  CheckCircle, XCircle, Send, Eye, EyeOff,
  FileText, LogOut, Settings, Users
} from "lucide-react";

/* ═══ TRANSLATIONS ═══ */
const tr = {
  en: {
    dashboard:"Dashboard",courses:"My courses",schedule:"Schedule",attendance:"Attendance",
    notifications:"Notifications",feedback:"Feedback",settings:"Settings",logout:"Log out",
    search:"Search courses, schedule...",welcome:"Welcome back,",studentName:"Ahmad Hassan",
    agenda:"AGENDA",allEvents:"ALL EVENTS",next:"Next",
    noClass:"No more classes today.",
    credits:"Credits",activeCourses:"Active courses",progress:"Semester",
    myCourses:"MY COURSES",viewAll:"VIEW ALL",register:"REGISTER",
    cr:"cr",sec:"Sec",instructor:"Dr.",enrolled:"students",
    weeklySchedule:"SCHEDULE",weekly:"WEEKLY",daily:"DAILY",export:"EXPORT",
    mon:"MON",tue:"TUE",wed:"WED",thu:"THU",fri:"FRI",
    attendanceTitle:"ATTENDANCE",viewLogs:"LOGS",sendExcuse:"EXCUSE",
    present:"P",absent:"A",excused:"E",
    absLeft:"left",dropRisk:"Drop risk!",safe:"Safe",
    notifTitle:"NOTIFICATIONS",markRead:"MARK READ",
    justNow:"Now",hoursAgo:"{0}h",daysAgo:"{0}d",
    feedbackTitle:"FEEDBACK",evalLogs:"EVAL LOGS",
    feedbackCta:"Submit course evaluations",openForm:"OPEN FORM",
    selectCourse:"Select course...",courseR:"Course",instrR:"Instructor",
    yourFeedback:"Comments",fbPlaceholder:"Share your experience (min 20 chars)...",
    anon:"Anonymous",submit:"Submit",charMin:"{0}/20",
  },
  ar: {
    dashboard:"الرئيسية",courses:"موادي",schedule:"الجدول",attendance:"الحضور",
    notifications:"الإشعارات",feedback:"التقييم",settings:"الإعدادات",logout:"خروج",
    search:"بحث في المواد، الجدول...",welcome:"أهلاً،",studentName:"أحمد حسن",
    agenda:"جدول اليوم",allEvents:"كل الأحداث",next:"التالي",
    noClass:"لا حصص إضافية اليوم.",
    credits:"أرصدة",activeCourses:"المواد",progress:"الفصل",
    myCourses:"موادي",viewAll:"الكل",register:"تسجيل",
    cr:"ر",sec:"شعبة",instructor:"د.",enrolled:"طالب",
    weeklySchedule:"الجدول",weekly:"أسبوعي",daily:"يومي",export:"تصدير",
    mon:"إثنين",tue:"ثلاثاء",wed:"أربعاء",thu:"خميس",fri:"جمعة",
    attendanceTitle:"الحضور",viewLogs:"السجلات",sendExcuse:"عذر",
    present:"ح",absent:"غ",excused:"ع",
    absLeft:"متبقي",dropRisk:"خطر حذف!",safe:"آمن",
    notifTitle:"الإشعارات",markRead:"قراءة الكل",
    justNow:"الآن",hoursAgo:"{0}س",daysAgo:"{0}ي",
    feedbackTitle:"التقييم",evalLogs:"السجلات",
    feedbackCta:"قدّم تقييم المواد",openForm:"فتح النموذج",
    selectCourse:"اختر مادة...",courseR:"المادة",instrR:"المدرّس",
    yourFeedback:"ملاحظات",fbPlaceholder:"شاركنا تجربتك (20 حرف على الأقل)...",
    anon:"مجهول",submit:"إرسال",charMin:"{0}/20",
  },
};

/* ═══ DATA ═══ */
const COURSES = [
  { id:"CSC310",name:"Data Structures",nameAr:"هياكل البيانات",credits:3,sec:"A",dr:"Dr. Mansour",drAr:"د. منصور",n:42,color:"#D82018" },
  { id:"CSC320",name:"Algorithms",nameAr:"الخوارزميات",credits:3,sec:"B",dr:"Dr. Haddad",drAr:"د. حداد",n:38,color:"#085838" },
  { id:"MTH201",name:"Linear Algebra",nameAr:"الجبر الخطي",credits:3,sec:"A",dr:"Dr. Farah",drAr:"د. فرح",n:55,color:"#1D6FA3" },
  { id:"CSC350",name:"Database Systems",nameAr:"قواعد البيانات",credits:3,sec:"A",dr:"Dr. Karam",drAr:"د. كرم",n:36,color:"#7C4DBC" },
  { id:"ENG201",name:"Technical English",nameAr:"إنجليزية تقنية",credits:2,sec:"C",dr:"Dr. Aoun",drAr:"د. عون",n:60,color:"#D4890A" },
];

const SCHED = {
  mon:[{id:"CSC310",s:"08:00",e:"09:30",r:"B204"},{id:"MTH201",s:"10:00",e:"11:30",r:"A101"}],
  tue:[{id:"CSC320",s:"09:00",e:"10:30",r:"B310"},{id:"ENG201",s:"13:00",e:"14:30",r:"C105"}],
  wed:[{id:"CSC310",s:"08:00",e:"09:30",r:"B204"},{id:"CSC350",s:"11:00",e:"12:30",r:"Lab3"}],
  thu:[{id:"CSC320",s:"09:00",e:"10:30",r:"B310"},{id:"MTH201",s:"10:00",e:"11:30",r:"A101"},{id:"ENG201",s:"13:00",e:"14:30",r:"C105"}],
  fri:[{id:"CSC350",s:"11:00",e:"12:30",r:"Lab3"}],
};

const ATT = [
  {cid:"CSC310",tot:24,p:22,a:1,ex:1,mx:6},
  {cid:"CSC320",tot:24,p:20,a:3,ex:1,mx:6},
  {cid:"MTH201",tot:24,p:23,a:1,ex:0,mx:6},
  {cid:"CSC350",tot:20,p:15,a:4,ex:1,mx:5},
  {cid:"ENG201",tot:24,p:24,a:0,ex:0,mx:6},
];

const NOTIFS = [
  {id:1,type:"schedule",t:"Room change — CSC310",tAr:"تغيير قاعة — CSC310",b:"B204 → B210 on Wed",bAr:"B204 → B210 الأربعاء",time:"now",read:false},
  {id:2,type:"announce",t:"Midterm schedule published",tAr:"جدول النصفي نُشر",b:"Check exam section",bAr:"راجع قسم الامتحانات",time:"2h",read:false},
  {id:3,type:"absence",t:"Excuse approved — CSC320",tAr:"تمت الموافقة — CSC320",b:"March 10 approved",bAr:"10 آذار تمت الموافقة",time:"1d",read:true},
  {id:4,type:"schedule",t:"Cancelled — MTH201 Thu",tAr:"إلغاء — MTH201 خميس",b:"Instructor absence",bAr:"غياب المدرّس",time:"2d",read:true},
];

/* ═══ COMPONENT ═══ */
export default function StudentDashboard() {
  const [lang, setLang] = useState("en");
  const [dark, setDark] = useState(false);
  const [sbOpen, setSbOpen] = useState(false);
  const [activeNav, setActiveNav] = useState("dashboard");
  const [notifs, setNotifs] = useState(NOTIFS);
  const [fbOpen, setFbOpen] = useState(false);
  const [fbCourse, setFbCourse] = useState("");
  const [fbCR, setFbCR] = useState(0);
  const [fbIR, setFbIR] = useState(0);
  const [fbTxt, setFbTxt] = useState("");
  const [fbAnon, setFbAnon] = useState(true);

  const rtl = lang === "ar";
  const t = (k) => tr[lang]?.[k] || tr.en[k] || k;
  const gc = (id) => COURSES.find(c => c.id === id);
  const unread = notifs.filter(n => !n.read).length;

  const c = {
    bg:dark?"#0D1017":"#F0F1F4", card:dark?"#161B26":"#FFFFFF",
    sb:dark?"#111620":"#FFFFFF", brd:dark?"#1E2433":"#E3E5EA",
    brdL:dark?"#252B3B":"#EDEEF2",
    t1:dark?"#F0F1F4":"#1A1C23", t2:dark?"#8892A8":"#5A5F72", t3:dark?"#4E5670":"#9CA1B0",
    red:"#D82018", rBg:dark?"#2A1215":"#FDF2F1", rT:dark?"#F87171":"#D82018",
    grn:"#085838", gBg:dark?"#0C1E18":"#EDF7F1", gT:dark?"#4ADE80":"#085838",
    blu:"#1D6FA3", bBg:dark?"#0E1A28":"#EEF5FC", bT:dark?"#60A5FA":"#1D6FA3",
    wrn:"#D4890A", wBg:dark?"#261D08":"#FEF8ED", wT:dark?"#FBBF24":"#92610A",
  };

  const font = "'Cairo',sans-serif";

  const pill = (on) => ({
    padding:"3px 10px",borderRadius:16,fontSize:10,fontWeight:600,
    fontFamily:font,cursor:"pointer",letterSpacing:"0.04em",
    border:`1.5px solid ${on?c.red:c.brd}`,
    background:on?c.rBg:"transparent",color:on?c.rT:c.t2,
    display:"inline-flex",alignItems:"center",gap:3,
  });

  const crd = (extra) => ({
    background:c.card,border:`1px solid ${c.brd}`,borderRadius:12,...extra,
  });

  const hdr = { display:"flex",alignItems:"center",gap:6,marginBottom:8,flexWrap:"wrap" };
  const hdrL = { fontSize:11,fontWeight:700,letterSpacing:"0.06em",color:c.t1 };

  const navItems = [
    {k:"dashboard",I:LayoutDashboard},{k:"courses",I:BookOpen},{k:"schedule",I:CalendarDays},
    {k:"attendance",I:ClipboardCheck},{k:"notifications",I:Bell},{k:"feedback",I:Star},
  ];

  const dayKey = ["sun","mon","tue","wed","thu","fri","sat"][new Date().getDay()];
  const todayCls = SCHED[dayKey] || [];
  const dayNames = rtl ? ["أحد","إثنين","ثلاثاء","أربعاء","خميس","جمعة","سبت"] : ["SUN","MON","TUE","WED","THU","FRI","SAT"];

  /* ═══ FEEDBACK MODAL ═══ */
  const FeedbackModal = () => {
    if (!fbOpen) return null;
    const Stars = ({v, set}) => (
      <div style={{display:"flex",gap:1}}>
        {[1,2,3,4,5].map(s=>(
          <button key={s} onClick={()=>set(s)} style={{background:"transparent",border:"none",cursor:"pointer",fontSize:20,lineHeight:1,padding:0,color:s<=v?"#F59E0B":dark?"#2A2D36":"#D5D7DE"}}>★</button>
        ))}
      </div>
    );
    return (
      <div style={{position:"absolute",inset:0,background:"rgba(0,0,0,0.45)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100,padding:20}}>
        <div style={{...crd({padding:"20px 24px"}),width:"100%",maxWidth:460,maxHeight:"90vh",overflowY:"auto",position:"relative"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
            <span style={{...hdrL,fontSize:13}}>{t("feedbackTitle")}</span>
            <button onClick={()=>setFbOpen(false)} style={{background:"transparent",border:"none",cursor:"pointer",color:c.t3,fontSize:18,fontWeight:500}}>✕</button>
          </div>
          <select value={fbCourse} onChange={e=>setFbCourse(e.target.value)} dir={rtl?"rtl":"ltr"}
            style={{width:"100%",padding:"8px 12px",borderRadius:8,border:`1px solid ${c.brd}`,fontSize:12,fontFamily:font,background:c.card,color:fbCourse?c.t1:c.t3,outline:"none",marginBottom:14}}>
            <option value="">{t("selectCourse")}</option>
            {COURSES.map(co=><option key={co.id} value={co.id}>{co.id} — {rtl?co.nameAr:co.name}</option>)}
          </select>
          {fbCourse && <>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:14}}>
              <div><div style={{fontSize:11,color:c.t2,marginBottom:4}}>{t("courseR")}</div><Stars v={fbCR} set={setFbCR}/></div>
              <div><div style={{fontSize:11,color:c.t2,marginBottom:4}}>{t("instrR")}</div><Stars v={fbIR} set={setFbIR}/></div>
            </div>
            <div style={{marginBottom:14}}>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:c.t2,marginBottom:4}}>
                <span>{t("yourFeedback")}</span>
                <span style={{color:fbTxt.length>=20?c.gT:c.t3}}>{t("charMin").replace("{0}",fbTxt.length)}</span>
              </div>
              <textarea value={fbTxt} onChange={e=>setFbTxt(e.target.value)} placeholder={t("fbPlaceholder")} dir={rtl?"rtl":"ltr"} rows={3}
                style={{width:"100%",padding:"10px 12px",borderRadius:8,border:`1px solid ${c.brd}`,fontSize:12,fontFamily:font,background:dark?"#1A1F2E":"#F8F9FB",color:c.t1,outline:"none",resize:"none",boxSizing:"border-box"}}/>
            </div>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10}}>
              <label onClick={()=>setFbAnon(!fbAnon)} style={{display:"flex",alignItems:"center",gap:6,fontSize:11,color:c.t2,cursor:"pointer"}}>
                <div style={{width:32,height:17,borderRadius:9,background:fbAnon?c.red:dark?"#2A2D36":"#D1D5DB",position:"relative",cursor:"pointer"}}>
                  <div style={{width:13,height:13,borderRadius:"50%",background:"#fff",position:"absolute",top:2,left:fbAnon?(rtl?2:17):(rtl?17:2),transition:"left 0.2s"}}/>
                </div>
                {fbAnon?<EyeOff size={12}/>:<Eye size={12}/>}{t("anon")}
              </label>
              <button style={{padding:"7px 18px",borderRadius:8,fontSize:12,fontWeight:600,fontFamily:font,border:"none",cursor:"pointer",background:c.red,color:"#fff",opacity:fbTxt.length<20||fbCR===0?0.4:1,display:"inline-flex",alignItems:"center",gap:4}}>
                <Send size={12}/>{t("submit")}
              </button>
            </div>
          </>}
        </div>
      </div>
    );
  };

  /* ═══ RENDER ═══ */
  return (
    <div style={{fontFamily:font,direction:rtl?"rtl":"ltr",background:c.bg,color:c.t1,height:"100vh",display:"flex",overflow:"hidden",position:"relative"}}>
      <FeedbackModal />

      {/* ── SIDEBAR ── */}
      <div style={{width:sbOpen?190:56,background:c.sb,borderRight:rtl?"none":`1px solid ${c.brd}`,borderLeft:rtl?`1px solid ${c.brd}`:"none",display:"flex",flexDirection:"column",padding:"12px 0",transition:"width 0.2s",flexShrink:0,position:"relative"}}>
        <div style={{display:"flex",alignItems:"center",gap:8,padding:sbOpen?"0 14px 12px":"0 0 12px",justifyContent:sbOpen?"flex-start":"center",borderBottom:`1px solid ${c.brd}`,marginBottom:8}}>
          <div style={{width:30,height:30,borderRadius:8,background:c.red,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontWeight:700,fontSize:12,fontFamily:font,flexShrink:0}}>LU</div>
          {sbOpen&&<span style={{fontSize:13,fontWeight:700,color:c.t1,fontFamily:font}}>LUScheduler</span>}
        </div>
        {navItems.map(({k,I})=>{
          const on = activeNav===k;
          return (
            <button key={k} onClick={()=>{setActiveNav(k); if(k==="feedback")setFbOpen(true);}}
              style={{display:"flex",alignItems:"center",gap:8,padding:sbOpen?"7px 14px":"7px 0",justifyContent:sbOpen?"flex-start":"center",background:on?c.rBg:"transparent",color:on?c.rT:c.t3,border:"none",borderRadius:8,cursor:"pointer",fontSize:12,fontWeight:on?600:400,fontFamily:font,margin:"1px 6px",minHeight:36,width:sbOpen?"calc(100% - 12px)":38,transition:"all 0.15s",position:"relative"}}>
              <I size={17}/>
              {sbOpen&&<span>{t(k)}</span>}
              {k==="notifications"&&unread>0&&<span style={{position:sbOpen?"static":"absolute",top:2,[rtl?"left":"right"]:sbOpen?"auto":2,background:c.red,color:"#fff",fontSize:9,fontWeight:700,borderRadius:8,padding:"0px 4px",minWidth:14,textAlign:"center",marginLeft:sbOpen&&!rtl?"auto":0,marginRight:sbOpen&&rtl?"auto":0}}>{unread}</span>}
            </button>
          );
        })}
        <button onClick={()=>setSbOpen(!sbOpen)} style={{position:"absolute",top:52,[rtl?"left":"right"]:-12,width:24,height:24,borderRadius:"50%",background:c.card,border:`1px solid ${c.brd}`,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:c.t3,padding:0,zIndex:10}}>
          {sbOpen?(rtl?<ChevronRight size={12}/>:<ChevronLeft size={12}/>):(rtl?<ChevronLeft size={12}/>:<ChevronRight size={12}/>)}
        </button>
        <div style={{marginTop:"auto",borderTop:`1px solid ${c.brd}`,paddingTop:8}}>
          {[{k:"settings",I:Settings},{k:"logout",I:LogOut}].map(({k,I})=>(
            <button key={k} style={{display:"flex",alignItems:"center",gap:8,padding:sbOpen?"7px 14px":"7px 0",justifyContent:sbOpen?"flex-start":"center",background:"transparent",color:c.t3,border:"none",borderRadius:8,cursor:"pointer",fontSize:11,fontFamily:font,margin:"1px 6px",width:sbOpen?"calc(100% - 12px)":38,minHeight:34}}>
              <I size={15}/>{sbOpen&&<span>{t(k)}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* ── MAIN ── */}
      <div style={{flex:1,display:"flex",flexDirection:"column",minWidth:0,overflow:"hidden"}}>

        {/* TOP BAR */}
        <div style={{height:48,background:c.card,borderBottom:`1px solid ${c.brd}`,display:"flex",alignItems:"center",padding:"0 18px",gap:8,flexShrink:0}}>
          <div style={{flex:1,maxWidth:300,display:"flex",alignItems:"center",gap:6,background:dark?"#1A1F2E":"#F4F5F7",borderRadius:8,padding:"5px 12px"}}>
            <Search size={13} style={{color:c.t3,flexShrink:0}}/>
            <input placeholder={t("search")} dir={rtl?"rtl":"ltr"} style={{border:"none",background:"transparent",outline:"none",fontSize:12,color:c.t1,fontFamily:font,width:"100%"}}/>
          </div>
          <div style={{marginLeft:rtl?0:"auto",marginRight:rtl?"auto":0,display:"flex",alignItems:"center",gap:6}}>
            <button onClick={()=>setLang(lang==="en"?"ar":"en")} style={{...pill(false),padding:"3px 10px"}}><Globe size={11}/>{lang==="en"?"عربي":"EN"}</button>
            <button onClick={()=>setDark(!dark)} style={{background:"transparent",border:`1px solid ${c.brd}`,borderRadius:"50%",width:30,height:30,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:c.t2,padding:0}}>
              {dark?<Sun size={13}/>:<Moon size={13}/>}
            </button>
            <button onClick={()=>setActiveNav("notifications")} style={{background:"transparent",border:`1px solid ${c.brd}`,borderRadius:"50%",width:30,height:30,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:c.t2,padding:0,position:"relative"}}>
              <Bell size={13}/>
              {unread>0&&<span style={{position:"absolute",top:-2,right:-2,width:14,height:14,borderRadius:"50%",background:c.red,color:"#fff",fontSize:8,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center"}}>{unread}</span>}
            </button>
            <div style={{display:"flex",alignItems:"center",gap:6,padding:"2px 8px 2px 2px",borderRadius:20,border:`1px solid ${c.brd}`,cursor:"pointer"}}>
              <div style={{width:26,height:26,borderRadius:"50%",background:c.red,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:10,fontWeight:700,fontFamily:font}}>{rtl?"أح":"AH"}</div>
              <span style={{fontSize:12,fontWeight:500,color:c.t1,fontFamily:font}}>{t("studentName")}</span>
            </div>
          </div>
        </div>

        {/* ── DASHBOARD GRID ── */}
        <div style={{flex:1,padding:14,display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gridTemplateRows:"auto 1fr 1fr",gap:12,overflow:"hidden",minHeight:0}}>

          {/* ── ROW 1: Stats (span 3) ── */}
          <div style={{gridColumn:"1/-1",display:"flex",gap:10}}>
            <div style={{fontSize:12,color:c.t2,marginRight:rtl?0:4,marginLeft:rtl?4:0,display:"flex",flexDirection:"column",justifyContent:"center"}}>
              <span style={{fontSize:11,color:c.t3}}>{t("welcome")}</span>
              <span style={{fontSize:16,fontWeight:700,color:c.t1,whiteSpace:"nowrap"}}>{t("studentName")}</span>
            </div>
            {[
              {v:"14/18",l:t("credits"),I:BookOpen},
              {v:"5",l:t("activeCourses"),I:FileText},
              {v:"67%",l:t("progress"),I:Clock},
            ].map((s,i)=>(
              <div key={i} style={{...crd({padding:"8px 16px"}),display:"flex",alignItems:"center",gap:10,flex:1}}>
                <div style={{width:30,height:30,borderRadius:8,background:c.rBg,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                  <s.I size={14} style={{color:c.rT}}/>
                </div>
                <div>
                  <div style={{fontSize:9,color:c.t3,letterSpacing:"0.04em",fontWeight:600}}>{s.l}</div>
                  <div style={{fontSize:18,fontWeight:700,color:c.t1,lineHeight:1.1}}>{s.v}</div>
                </div>
              </div>
            ))}
          </div>

          {/* ── ROW 2 COL 1: Agenda ── */}
          <div style={{...crd({padding:"14px 16px"}),display:"flex",flexDirection:"column",overflow:"hidden"}}>
            <div style={hdr}>
              <span style={hdrL}>{t("agenda")}</span>
              <span style={{marginLeft:rtl?0:"auto",marginRight:rtl?"auto":0}}><button style={pill(false)}>{t("allEvents")}</button></span>
            </div>
            <div style={{flex:1,overflowY:"auto",display:"flex",flexDirection:"column",gap:8}}>
              {todayCls.length===0?(
                <div style={{color:c.t3,fontSize:11,textAlign:"center",padding:"20px 0"}}>{t("noClass")}</div>
              ):todayCls.map((cls,i)=>{
                const co=gc(cls.id);
                return (
                  <div key={i} style={{display:"flex",gap:0,border:`1px solid ${c.brdL}`,borderRadius:10,overflow:"hidden"}}>
                    <div style={{width:50,background:dark?"#1A1F2E":"#FAFBFC",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"8px 0",flexShrink:0,borderRight:rtl?"none":`1px solid ${c.brdL}`,borderLeft:rtl?`1px solid ${c.brdL}`:"none"}}>
                      <div style={{fontSize:9,color:c.t3,fontWeight:500}}>{dayNames[new Date().getDay()]}</div>
                      <div style={{fontSize:18,fontWeight:700,color:c.t1,lineHeight:1}}>{new Date().getDate()}</div>
                    </div>
                    <div style={{flex:1,padding:"8px 12px",minWidth:0}}>
                      <div style={{display:"flex",alignItems:"center",gap:6}}>
                        <span style={{fontSize:12,fontWeight:700,color:co?.color}}>{cls.id}</span>
                        <span style={{fontSize:11,color:c.t1,fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{rtl?co?.nameAr:co?.name}</span>
                        {i===0&&<span style={{padding:"1px 6px",borderRadius:4,fontSize:9,fontWeight:600,background:c.gBg,color:c.gT,flexShrink:0,marginLeft:rtl?0:"auto",marginRight:rtl?"auto":0}}>{t("next")}</span>}
                      </div>
                      <div style={{display:"flex",gap:10,fontSize:10,color:c.t2,marginTop:3}}>
                        <span style={{display:"inline-flex",alignItems:"center",gap:3}}><Clock size={10}/>{cls.s}–{cls.e}</span>
                        <span style={{display:"inline-flex",alignItems:"center",gap:3}}><MapPin size={10}/>{cls.r}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── ROW 2 COL 2-3: Schedule (span 2) ── */}
          <div style={{...crd({padding:"14px 16px"}),gridColumn:"span 2",display:"flex",flexDirection:"column",overflow:"hidden"}}>
            <div style={hdr}>
              <span style={hdrL}>{t("weeklySchedule")}</span>
              <span style={{marginLeft:rtl?0:"auto",marginRight:rtl?"auto":0,display:"flex",gap:4}}>
                <button style={pill(true)}>{t("weekly")}</button>
                <button style={pill(false)}>{t("daily")}</button>
                <button style={pill(false)}><Download size={10}/>{t("export")}</button>
              </span>
            </div>
            <div style={{flex:1,overflowY:"auto"}}>
              <table style={{width:"100%",borderCollapse:"collapse",fontSize:11,fontFamily:font}}>
                <thead>
                  <tr>
                    <th style={{padding:"6px 8px",textAlign:rtl?"right":"left",color:c.t3,fontSize:10,fontWeight:600,borderBottom:`1px solid ${c.brd}`,width:50}}></th>
                    {[t("mon"),t("tue"),t("wed"),t("thu"),t("fri")].map((d,i)=>(
                      <th key={i} style={{padding:"6px 4px",textAlign:"center",color:c.t2,fontSize:10,fontWeight:600,borderBottom:`1px solid ${c.brd}`,letterSpacing:"0.04em"}}>{d}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {["08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00"].map(hr=>(
                    <tr key={hr}>
                      <td style={{padding:"8px 8px",fontSize:10,color:c.t3,borderBottom:`1px solid ${c.brdL}`,fontVariantNumeric:"tabular-nums"}}>{hr}</td>
                      {["mon","tue","wed","thu","fri"].map(day=>{
                        const cls=(SCHED[day]||[]).find(s=>s.s===hr);
                        const co=cls?gc(cls.id):null;
                        return (
                          <td key={day} style={{padding:"2px 2px",borderBottom:`1px solid ${c.brdL}`}}>
                            {cls&&(
                              <div style={{background:co?.color+(dark?"30":"14"),borderLeft:rtl?"none":`3px solid ${co?.color}`,borderRight:rtl?`3px solid ${co?.color}`:"none",borderRadius:0,padding:"5px 7px"}}>
                                <div style={{fontSize:11,fontWeight:700,color:c.t1}}>{cls.id}</div>
                                <div style={{fontSize:9,color:c.t2,marginTop:1}}>{cls.s}–{cls.e}</div>
                                <div style={{fontSize:9,color:c.t3,display:"flex",alignItems:"center",gap:2,marginTop:1}}><MapPin size={8}/>{cls.r}</div>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── ROW 3 COL 1: Courses ── */}
          <div style={{...crd({padding:"14px 16px"}),display:"flex",flexDirection:"column",overflow:"hidden"}}>
            <div style={hdr}>
              <span style={hdrL}>{t("myCourses")}</span>
              <span style={{fontSize:10,color:c.t3}}>14/18 {t("cr")}</span>
              <span style={{marginLeft:rtl?0:"auto",marginRight:rtl?"auto":0}}><button style={pill(true)}>{t("register")}</button></span>
            </div>
            <div style={{flex:1,overflowY:"auto",display:"flex",flexDirection:"column",gap:6}}>
              {COURSES.map(co=>(
                <div key={co.id} style={{display:"flex",alignItems:"center",gap:10,padding:"8px 10px",borderRadius:8,border:`1px solid ${c.brdL}`,cursor:"pointer"}}>
                  <div style={{width:4,height:32,borderRadius:2,background:co.color,flexShrink:0}}/>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:12,fontWeight:600,color:c.t1}}>{co.id}</div>
                    <div style={{fontSize:10,color:c.t2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{rtl?co.nameAr:co.name}</div>
                  </div>
                  <div style={{textAlign:"right",flexShrink:0}}>
                    <div style={{fontSize:10,color:c.t3}}>{co.sec} {co.credits}{t("cr")}</div>
                    <div style={{fontSize:10,color:c.t2}}>{rtl?co.drAr:co.dr}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── ROW 3 COL 2: Attendance ── */}
          <div style={{...crd({padding:"14px 16px"}),display:"flex",flexDirection:"column",overflow:"hidden"}}>
            <div style={hdr}>
              <span style={hdrL}>{t("attendanceTitle")}</span>
              <span style={{marginLeft:rtl?0:"auto",marginRight:rtl?"auto":0,display:"flex",gap:4}}>
                <button style={pill(false)}>{t("viewLogs")}</button>
                <button style={pill(false)}>{t("sendExcuse")}</button>
              </span>
            </div>
            <div style={{flex:1,overflowY:"auto",display:"flex",flexDirection:"column",gap:8}}>
              {ATT.map(a=>{
                const co=gc(a.cid);
                const rate=Math.round((a.p/a.tot)*100);
                const left=a.mx-a.a;
                const danger=left<=1; const warn=left<=2&&!danger;
                return (
                  <div key={a.cid}>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:4}}>
                      <div style={{display:"flex",alignItems:"center",gap:6}}>
                        <div style={{width:8,height:8,borderRadius:"50%",background:co?.color}}/>
                        <span style={{fontSize:11,fontWeight:600,color:c.t1}}>{a.cid}</span>
                        <span style={{fontSize:10,color:c.t2}}>
                          <span style={{color:c.gT}}>{a.p}{t("present")}</span>{" "}
                          <span style={{color:c.rT}}>{a.a}{t("absent")}</span>
                          {a.ex>0&&<span style={{color:c.bT}}> {a.ex}{t("excused")}</span>}
                        </span>
                      </div>
                      <div style={{display:"flex",alignItems:"center",gap:6}}>
                        <span style={{fontSize:11,fontWeight:700,color:rate>=80?c.gT:rate>=60?c.wT:c.rT}}>{rate}%</span>
                        {danger?<span style={{padding:"1px 6px",borderRadius:4,fontSize:9,fontWeight:600,background:c.rBg,color:c.rT}}>{t("dropRisk")}</span>
                        :warn?<span style={{padding:"1px 6px",borderRadius:4,fontSize:9,fontWeight:600,background:c.wBg,color:c.wT}}>{left} {t("absLeft")}</span>
                        :<span style={{padding:"1px 6px",borderRadius:4,fontSize:9,fontWeight:600,background:c.gBg,color:c.gT}}>{t("safe")}</span>}
                      </div>
                    </div>
                    <div style={{height:4,borderRadius:2,background:dark?"#1E2433":"#EDEEF2",overflow:"hidden"}}>
                      <div style={{height:"100%",borderRadius:2,width:`${rate}%`,background:rate>=80?c.grn:rate>=60?c.wrn:c.red,transition:"width 0.3s"}}/>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── ROW 3 COL 3: Notifications + Feedback CTA ── */}
          <div style={{display:"flex",flexDirection:"column",gap:10,overflow:"hidden"}}>
            {/* Notifications */}
            <div style={{...crd({padding:"14px 16px"}),flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
              <div style={hdr}>
                <span style={hdrL}>{t("notifTitle")}</span>
                {unread>0&&<span style={{padding:"1px 7px",borderRadius:8,fontSize:9,fontWeight:700,background:c.rBg,color:c.rT}}>{unread}</span>}
                <span style={{marginLeft:rtl?0:"auto",marginRight:rtl?"auto":0}}>
                  <button onClick={()=>setNotifs(p=>p.map(n=>({...n,read:true})))} style={pill(false)}>{t("markRead")}</button>
                </span>
              </div>
              <div style={{flex:1,overflowY:"auto",display:"flex",flexDirection:"column",gap:0}}>
                {notifs.map((n,i)=>{
                  const icons={schedule:{I:CalendarDays,bg:c.bBg,cl:c.bT},announce:{I:Bell,bg:c.wBg,cl:c.wT},absence:{I:CheckCircle,bg:c.gBg,cl:c.gT}};
                  const{I:NIcon,bg,cl}=icons[n.type]||icons.announce;
                  const ts=n.time==="now"?t("justNow"):n.time.includes("h")?t("hoursAgo").replace("{0}",n.time.replace("h","")):t("daysAgo").replace("{0}",n.time.replace("d",""));
                  return (
                    <div key={n.id} onClick={()=>setNotifs(p=>p.map(x=>x.id===n.id?{...x,read:true}:x))}
                      style={{display:"flex",alignItems:"flex-start",gap:8,padding:"8px 0",borderBottom:i<notifs.length-1?`1px solid ${c.brdL}`:"none",cursor:"pointer"}}>
                      <div style={{width:28,height:28,borderRadius:8,background:bg,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                        <NIcon size={13} style={{color:cl}}/>
                      </div>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontSize:11,fontWeight:n.read?400:600,color:c.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{rtl?n.tAr:n.t}</div>
                        <div style={{fontSize:10,color:c.t2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{rtl?n.bAr:n.b}</div>
                      </div>
                      <div style={{display:"flex",alignItems:"center",gap:4,flexShrink:0}}>
                        <span style={{fontSize:9,color:c.t3}}>{ts}</span>
                        {!n.read&&<div style={{width:6,height:6,borderRadius:"50%",background:c.red}}/>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Feedback CTA */}
            <div onClick={()=>setFbOpen(true)} style={{...crd({padding:"14px 16px"}),cursor:"pointer",display:"flex",alignItems:"center",gap:12,flexShrink:0}}>
              <div style={{width:36,height:36,borderRadius:10,background:c.rBg,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                <Star size={18} style={{color:c.rT}}/>
              </div>
              <div style={{flex:1}}>
                <div style={{fontSize:12,fontWeight:600,color:c.t1}}>{t("feedbackTitle")}</div>
                <div style={{fontSize:10,color:c.t2}}>{t("feedbackCta")}</div>
              </div>
              <button style={pill(true)}>{t("openForm")}</button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
