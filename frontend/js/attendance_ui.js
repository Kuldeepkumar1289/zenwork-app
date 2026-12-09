// __zenLockPunchBtnHelper: lock punch button after checkout until next day
function __zenSyncPunchButtonState(att) {
  const btn = document.getElementById("punchActionBtn");
  const statusLabel = document.getElementById("shiftStatusLabel");
  const pulseDot = document.getElementById("livePulseDot");
  if (!btn) return;

  if (!att) {
    btn.textContent = "Check in";
    btn.disabled = false;
    btn.className = btn.className.replace(/opacity-60|cursor-not-allowed/g, "").trim();
    if (statusLabel) statusLabel.textContent = "Not checked in";
  } else if (!att.punch_out) {
    btn.textContent = "Check out";
    btn.disabled = false;
    btn.className = btn.className.replace(/opacity-60|cursor-not-allowed/g, "").trim();
    if (statusLabel) statusLabel.textContent = "Checked in";
    if (pulseDot) pulseDot.className = "w-1.5 h-1.5 rounded-full bg-[#1E6B52] animate-pulse";
  } else {
    btn.textContent = "Shift Completed";
    btn.disabled = true;
    if (!btn.className.includes("opacity-60")) btn.className += " opacity-60 cursor-not-allowed";
    if (statusLabel) statusLabel.textContent = "Checked out for today";
    if (pulseDot) pulseDot.className = "w-1.5 h-1.5 rounded-full bg-gray-400";
  }
}

/* =========================================================
   FACE-API.JS LOADER + WEBCAM MODAL FOR CHECK-IN
   ========================================================= */
let __zenFaceModelsLoaded = false;

async function ensureFaceApiModels() {
  if (!window.faceapi) {
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/dist/face-api.js";
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error("Could not load camera face recognition library. Check internet connection."));
      document.head.appendChild(s);
    });
  }

  if (!__zenFaceModelsLoaded) {
    const tf = window.faceapi?.tf || window.tf;
    if (tf && typeof tf.ready === "function") {
      try {
        await tf.ready();
      } catch (_) {
        if (typeof tf.setBackend === "function") {
          for (const b of ["webgl", "cpu"]) {
            try {
              await tf.setBackend(b);
              await tf.ready();
              break;
            } catch (__) {}
          }
        }
      }
    }
    const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model";
    await Promise.all([
      window.faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      window.faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL),
      window.faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
    ]);
    if (tf && typeof tf.ready === "function") {
      await tf.ready();
    }
    __zenFaceModelsLoaded = true;
  }
}

function openFaceCameraModal({ isEnrollment, modeLabel }) {
  return new Promise((resolve, reject) => {
    document.getElementById("zenFaceModal")?.remove();

    const modal = document.createElement("div");
    modal.id = "zenFaceModal";
    modal.style.cssText = `
      position: fixed; inset: 0; z-index: 12000;
      background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(5px);
      display: flex; align-items: center; justify-content: center; padding: 16px;
    `;

    modal.innerHTML = `
      <div style="background:#FFFFFF;color:#0F172A;width:100%;max-width:420px;border-radius:20px;padding:20px;box-shadow:0 24px 60px rgba(15,23,42,0.3);font-family:inherit;"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><div><h3 style="margin:0;font-size:16px;font-weight:700;">
              ${isEnrollment ? "Register Your Face (One-Time)" : "Face Verification for Check-In"}
            </h3><p style="margin:2px 0 0;font-size:11px;color:#475569;">${modeLabel}</p></div><button type="button" id="zenFaceCloseBtn" style="border:1px solid #CBD5E1;background:#F8FAFC;border-radius:8px;padding:4px 10px;cursor:pointer;font-weight:700;">X</button></div><div style="position:relative;width:100%;aspect-ratio:4/3;background:#0F172A;border-radius:14px;overflow:hidden;margin-bottom:12px;"><video id="zenFaceVideo" autoplay muted playsinline style="width:100%;height:100%;object-fit:cover;transform:scaleX(-1);"></video><div style="position:absolute;inset:14%;border:2px dashed rgba(255,255,255,0.65);border-radius:50%;pointer-events:none;"></div></div><p id="zenFaceHint" style="margin:0 0 12px;font-size:12px;color:#334155;text-align:center;">
          Starting camera and loading face scanner...
        </p><div style="display:flex;gap:8px;"><button type="button" id="zenFaceCancelBtn" style="flex:1;padding:10px;border-radius:10px;border:1px solid #CBD5E1;background:#FFFFFF;color:#334155;font-weight:600;font-size:12px;cursor:pointer;">
            Cancel
          </button><button type="button" id="zenFaceCaptureBtn" disabled style="flex:2;padding:10px;border-radius:10px;border:none;background:#1E6B52;color:#FFFFFF;font-weight:600;font-size:12px;cursor:pointer;opacity:0.6;">
            ${isEnrollment ? "Capture & Register Face" : "Verify Face & Check In"}
          </button></div></div>
    `;

    document.body.appendChild(modal);

    let mediaStream = null;
    const cleanup = () => {
      if (mediaStream) {
        mediaStream.getTracks().forEach(t => t.stop());
        mediaStream = null;
      }
      modal.remove();
    };

    document.getElementById("zenFaceCloseBtn").onclick = () => {
      cleanup();
      reject(new Error("Camera verification cancelled."));
    };
    document.getElementById("zenFaceCancelBtn").onclick = () => {
      cleanup();
      reject(new Error("Camera verification cancelled."));
    };

    (async () => {
      try {
        const hintEl = document.getElementById("zenFaceHint");
        const capBtn = document.getElementById("zenFaceCaptureBtn");
        const videoEl = document.getElementById("zenFaceVideo");

        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false
        });
        videoEl.srcObject = mediaStream;
        await videoEl.play();

        await ensureFaceApiModels();
        hintEl.textContent = "Look straight into the camera in good lighting, then click the green button.";
        capBtn.disabled = false;
        capBtn.style.opacity = "1";

        capBtn.onclick = async () => {
          capBtn.disabled = true;
          capBtn.style.opacity = "0.6";
          hintEl.textContent = "Scanning face...";

          try {
            const detection = await window.faceapi
              .detectSingleFace(videoEl, new window.faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
              .withFaceLandmarks(true)
              .withFaceDescriptor();

            if (!detection || !detection.descriptor) {
              hintEl.textContent = "No clear face detected. Move closer to the camera and try again.";
              capBtn.disabled = false;
              capBtn.style.opacity = "1";
              return;
            }

            const descriptorArray = Array.from(detection.descriptor);
            cleanup();
            resolve(descriptorArray);
          } catch (scanErr) {
            hintEl.textContent = scanErr.message || "Face scan failed. Try again.";
            capBtn.disabled = false;
            capBtn.style.opacity = "1";
          }
        };
      } catch (err) {
        cleanup();
        reject(new Error(err.message || "Camera permission is required for face check-in."));
      }
    })();
  });
}

async function zenVerifyAndPunch() {
  const desktopBtn = document.getElementById("punchActionBtn");
  const mobileBtn = document.getElementById("mobileCheckInBtn");
  if (desktopBtn) desktopBtn.disabled = true;
  if (mobileBtn) mobileBtn.disabled = true;

  try {
    // CHECK-OUT FLOW: Office Wi-Fi required if not WFH; NO face match needed
    if (todayAttendance && todayAttendance.punch_in && !todayAttendance.punch_out) {
      await apiRequest("/attendance/punch-out", "POST", { notes: "Checked out via Zenwork" });
      if (typeof showToast === "function") {
        showToast("Checked out! Today's work hours have been logged.", "success");
      }
      if (typeof loadTodayAttendance === "function") await loadTodayAttendance();
      if (document.getElementById("attSecurityBanner")) await loadAttendanceSecurityBanner();
      return;
    }

    // ALREADY CHECKED OUT TODAY: Lock re-check-in until next day
    if (todayAttendance && todayAttendance.punch_in && todayAttendance.punch_out) {
      if (desktopBtn) {
        desktopBtn.textContent = "Shift Completed";
        desktopBtn.disabled = true;
        desktopBtn.setAttribute("disabled", "true");
        desktopBtn.classList.add("opacity-60", "cursor-not-allowed");
      }
      if (mobileBtn) {
        mobileBtn.textContent = "Completed";
        mobileBtn.disabled = true;
        mobileBtn.setAttribute("disabled", "true");
      }
      if (typeof showToast === "function") {
        showToast("Today's shift is already checked out. Multiple check-ins are not allowed in a day.", "info");
      }
      return;
    }

    // CHECK-IN FLOW: Check Wi-Fi + WFH + Face status first
    const statusInfo = await apiRequest("/attendance/verification-status");

    if (!statusInfo.has_approved_wfh) {
      if (!statusInfo.office_configured) {
        throw new Error("Office Wi-Fi IP is not set yet. Ask your Admin to save the Office Wi-Fi IP in Admin Control.");
      }
      if (!statusInfo.is_office_wifi) {
        throw new Error(`Connect to Office Wi-Fi first. Your current IP (${statusInfo.client_ip}) does not match the office network.`);
      }
    }

    const modeLabel = statusInfo.has_approved_wfh
      ? "Approved WFH Mode | Only live face verification required"
      : `Office Wi-Fi Verified (${statusInfo.client_ip}) | Face scan required`;

    if (!statusInfo.face_enrolled) {
      const enrollDescriptor = await openFaceCameraModal({ isEnrollment: true, modeLabel });
      await apiRequest("/attendance/face/enroll", "POST", { descriptor: enrollDescriptor });
      if (typeof showToast === "function") {
        showToast("Face registered! Now verifying live check-in...", "success");
      }
    }

    const liveDescriptor = await openFaceCameraModal({ isEnrollment: false, modeLabel });
    await apiRequest("/attendance/punch-in", "POST", {
      notes: statusInfo.has_approved_wfh ? "Checked in (WFH + Face)" : "Checked in (Office Wi-Fi + Face)",
      face_descriptor: liveDescriptor
    });

    if (typeof showToast === "function") {
      showToast("Verified & Checked in! Your work session timer has started.", "success");
    }
    if (typeof loadTodayAttendance === "function") await loadTodayAttendance();
    if (document.getElementById("attSecurityBanner")) await loadAttendanceSecurityBanner();
  } catch (err) {
    if (typeof showToast === "function") {
      showToast(err.message || "Attendance verification failed.", "error");
    } else {
      alert(err.message || "Attendance verification failed.");
    }
    if (desktopBtn) desktopBtn.disabled = false;
    if (mobileBtn) mobileBtn.disabled = false;
  }
}

window.handlePunchToggle = zenVerifyAndPunch;

/* attendance_ui.js — Structured Attendance, Verification & Leaves UI */

let currentLeaveFilter = "ALL";
let cachedLeavesList = [];

function _fmtHrsPretty(hrs) {
  const totalMins = Math.max(0, Math.round((Number(hrs) || 0) * 60));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h 00m`;
  return `${m} min`;
}

async function loadAttendanceSecurityBanner() {
  const banner = document.getElementById("attSecurityBanner");
  if (!banner) return;

  try {
    const info = await apiRequest("/attendance/verification-status");
    const isWfh = Boolean(info.has_approved_wfh);

    const ruleSummary = isWfh
      ? "Check-In: Face Scan | Check-Out: Direct (WFH Approved)"
      : "Check-In: Office Wi-Fi + Face Scan | Check-Out: Office Wi-Fi";

    const modeCard = isWfh
      ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">Approved WFH</span>`
      : `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#EBF3EF] text-[#1E6B52] border border-[#C5D8CE] whitespace-nowrap">In-Office Shift</span>`;

    const wifiCard = isWfh
      ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">Any Wi-Fi Allowed</span>`
      : info.is_office_wifi
      ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#E6F4EA] text-[#1E6B52] border border-[#B7DFC5] whitespace-nowrap"> Matched (${info.client_ip})</span>`
      : `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap"> Not Office Wi-Fi (${info.client_ip})</span>`;

    const faceCard = info.face_enrolled
      ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#E6F4EA] text-[#1E6B52] border border-[#B7DFC5] whitespace-nowrap">Face ID Registered </span>`
      : `<button type="button" onclick="handleStandaloneFaceEnroll()" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-semibold bg-[#1E6B52] hover:bg-[#15523E] text-white cursor-pointer whitespace-nowrap">+ Register Face ID</button>`;

    banner.innerHTML = `
      <div class="space-y-3"><!-- Top Header Row --><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 pb-2.5 border-b border-[#F0F4F2]"><div class="flex items-center gap-2"><h2 class="text-xs font-semibold text-gray-900">Check-In &amp; Check-Out Verification Status</h2></div><span class="text-[11px] font-medium text-gray-500">${ruleSummary}</span></div><!-- Clean 3-Column Status Strip --><div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5"><div class="px-3 py-2.5 rounded-xl bg-[#F9FBFA] border border-[#E6ECE8] flex items-center justify-between gap-2"><span class="text-[11px] font-medium text-gray-500">Mode</span>
            ${modeCard}
          </div><div class="px-3 py-2.5 rounded-xl bg-[#F9FBFA] border border-[#E6ECE8] flex items-center justify-between gap-2"><span class="text-[11px] font-medium text-gray-500">Office Wi-Fi</span>
            ${wifiCard}
          </div><div class="px-3 py-2.5 rounded-xl bg-[#F9FBFA] border border-[#E6ECE8] flex items-center justify-between gap-2"><span class="text-[11px] font-medium text-gray-500">Camera Face</span>
            ${faceCard}
          </div></div></div>
    `;
  } catch (err) {
    banner.innerHTML = `<p class="text-xs text-gray-500">Verification status unavailable: ${err.message}</p>`;
  }
}

async function handleStandaloneFaceEnroll() {
  try {
    const desc = await openFaceCameraModal({
      isEnrollment: true,
      modeLabel: "Register your face once so you can check in quickly"
    });
    await apiRequest("/attendance/face/enroll", "POST", { descriptor: desc });
    if (typeof showToast === "function") showToast("Face ID registered successfully!", "success");
    await loadAttendanceSecurityBanner();
  } catch (err) {
    if (typeof showToast === "function") showToast(err.message, "error");
  }
}

async function renderAttendanceSection() {
  const container = document.getElementById("section-dynamic");
  if (!container) return;

  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  container.innerHTML = `
    <div class="space-y-4 sm:space-y-5"><!-- Page Header --><div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3"><div><p class="text-[10px] font-semibold uppercase tracking-wider text-[#1E6B52]">ATTENDANCE &amp; WORK SESSIONS</p><h1 class="text-2xl sm:text-3xl font-bold text-gray-900 leading-tight mt-0.5">Attendance &amp; Leaves</h1><p class="text-xs text-gray-500 mt-1">Daily shift hours, Wi-Fi &amp; Face verification status, and WFH / leave requests.</p></div><div class="flex flex-wrap items-center gap-2 shrink-0">
          <button type="button" onclick="openRegularizeModal()" class="px-3.5 py-2 rounded-xl border border-[#DCE5DF] bg-white hover:bg-gray-50 text-gray-800 text-xs font-semibold transition cursor-pointer whitespace-nowrap">Regularize</button><button type="button" onclick="openLeaveModal('CASUAL')" class="px-4 py-2 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap">+ Leave / WFH</button></div></div><!-- Structured Wi-Fi & Face ID Verification Card --><div id="attSecurityBanner" class="bg-white p-4 sm:p-5 rounded-2xl border border-[#E6ECE8]"><p class="text-xs text-gray-400">Checking Office Wi-Fi &amp; Face ID status...</p></div><!-- 4 Responsive KPI Cards --><div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"><div class="bg-white p-4 rounded-2xl border border-[#E6ECE8] flex flex-col justify-between"><div class="flex items-center justify-between gap-2"><span class="text-xs text-gray-500">Today's Shift</span><span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#1E6B52] whitespace-nowrap">Live</span></div><p id="attTabTimer" class="text-xl sm:text-2xl font-extrabold text-gray-900 mt-2 tabular-nums">0 min</p><p id="attTabHours" class="text-[11px] text-gray-400 mt-0.5">0.00 hrs logged</p></div><div class="bg-white p-4 rounded-2xl border border-[#E6ECE8] flex flex-col justify-between"><div class="flex items-center justify-between gap-2"><span class="text-xs text-gray-500">Leave Balance</span><span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 whitespace-nowrap">+2 / mo</span></div><p id="attLeaveBal" class="text-xl sm:text-2xl font-extrabold text-gray-900 mt-2">-- days</p><p class="text-[11px] text-gray-400 mt-0.5">Carry-forward (min -5)</p></div><div class="bg-white p-4 rounded-2xl border border-[#E6ECE8] flex flex-col justify-between"><div class="flex items-center justify-between gap-2"><span class="text-xs text-gray-500">Monthly WFH</span><span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 whitespace-nowrap">Resets monthly</span></div><p id="attWfhBal" class="text-xl sm:text-2xl font-extrabold text-gray-900 mt-2">-- / 2</p><p class="text-[11px] text-gray-400 mt-0.5">Refreshes every month</p></div><div class="bg-white p-4 rounded-2xl border border-[#E6ECE8] flex flex-col justify-between"><div class="flex items-center justify-between gap-2"><span class="text-xs text-gray-500">Today's Mode</span><span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F2F8F5] text-[#1E6B52] whitespace-nowrap">Workspace</span></div><p id="attTabMode" class="text-xl sm:text-2xl font-extrabold text-[#1E6B52] mt-2">Office</p><p class="text-[11px] text-gray-400 mt-0.5">Active shift location</p></div></div><!-- TEAM WEEKLY HOURS SUMMARY (MANAGER / LEAD / HR / ADMIN) -->
      <div id="zenTeamWeeklyHoursCard" class="hidden bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#F0F4F2]">
          <div>
            <h2 class="text-sm font-semibold text-gray-900">Team Weekly Hours Summary</h2>
            <p id="zenTeamWklySub" class="text-xs text-gray-500 mt-0.5">Loading team weekly hours...</p>
          </div>
          <span id="zenTeamWklyScopeBadge" class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#EBF3EF] text-[#1E6B52]">Team</span>
        </div>
        <div id="zenTeamWklyBody" class="mt-3 overflow-x-auto text-xs text-gray-500">Loading...</div>
      </div>
      <!-- PER-DAY CHECK-IN HOURS LOG --><div class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5"><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#F0F4F2]"><div><h2 class="text-sm font-semibold text-gray-900">Daily Check-In &amp; Work Hours</h2><p id="monthlySummarySub" class="text-xs text-gray-500 mt-0.5">Loading monthly summary...</p></div><div class="flex items-center gap-2 shrink-0"><label for="attMonthPicker" class="text-xs text-gray-500 font-medium">Month:</label><input type="month" id="attMonthPicker" value="${defaultMonth}"
              onchange="loadMonthlyAttendanceHistory(this.value)"
              class="px-3 py-1.5 rounded-xl border border-[#DCE5DF] text-xs font-medium text-gray-800 bg-[#F9FBFA] focus:outline-none focus:border-[#1E6B52]"></div></div><div id="monthlyHistoryCards" class="mt-4 space-y-2.5"><div class="py-8 text-center text-xs text-gray-400">Loading daily check-in hours...</div></div></div><!-- LEAVE & WFH APPROVAL QUEUE --><div class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5"><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#F0F4F2]"><div><h2 class="text-sm font-semibold text-gray-900">Leave &amp; WFH Requests</h2><p class="text-xs text-gray-500 mt-0.5">Balances update automatically on Manager or HR approval.</p></div><div class="flex items-center gap-1.5 text-xs shrink-0"><button onclick="setLeaveTabFilter('ALL')" id="leave-tab-ALL" class="leave-tab-btn px-3 py-1.5 rounded-lg bg-[#EBF3EF] text-[#1E6B52] font-semibold cursor-pointer">All</button><button onclick="setLeaveTabFilter('LEAVE')" id="leave-tab-LEAVE" class="leave-tab-btn px-3 py-1.5 rounded-lg text-gray-500 hover:bg-gray-50 cursor-pointer">Leaves</button><button onclick="setLeaveTabFilter('WFH')" id="leave-tab-WFH" class="leave-tab-btn px-3 py-1.5 rounded-lg text-gray-500 hover:bg-gray-50 cursor-pointer">WFH</button></div></div><div id="leavesCardsList" class="mt-4 space-y-2.5"><div class="py-8 text-center text-xs text-gray-400">Loading requests...</div></div></div></div><!-- Apply Leave / WFH Modal --><div id="leaveModal" class="hidden fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50"><div class="bg-white rounded-2xl border border-[#E6ECE8] w-full max-w-md p-5 sm:p-6 shadow-xl"><div class="flex items-center justify-between mb-4"><h3 class="text-base font-semibold text-gray-900">Apply for Leave or WFH</h3><button onclick="closeLeaveModal()" class="text-gray-400 hover:text-gray-700 text-lg cursor-pointer">&times;</button></div><form id="applyLeaveForm" class="space-y-3.5 text-xs"><div><label class="block font-medium text-gray-700 mb-1">Request Category</label><select id="leaveType" class="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white focus:border-[#1E6B52] focus:outline-none"><option value="WFH">Work From Home (WFH)</option><option value="CASUAL">Casual Leave</option><option value="SICK">Sick Leave</option><option value="EARNED">Earned Leave</option></select></div><div class="grid grid-cols-2 gap-3"><div><label class="block font-medium text-gray-700 mb-1">Start Date</label><input type="date" id="leaveStartDate" required class="w-full px-3 py-2 rounded-xl border border-gray-200"></div><div><label class="block font-medium text-gray-700 mb-1">End Date</label><input type="date" id="leaveEndDate" required class="w-full px-3 py-2 rounded-xl border border-gray-200"></div></div><div><label class="block font-medium text-gray-700 mb-1">Short Reason</label><textarea id="leaveReason" rows="2" required placeholder="Brief reason or WFH plan..."
              class="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-[#1E6B52] focus:outline-none"></textarea></div><div class="pt-2 flex justify-end gap-2"><button type="button" onclick="closeLeaveModal()" class="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 cursor-pointer">Cancel</button><button type="submit" class="px-4 py-2 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white font-semibold cursor-pointer">Submit</button></div></form></div></div>
  `;

  document.getElementById("applyLeaveForm").addEventListener("submit", handleLeaveSubmit);

  await Promise.all([
    loadAttendanceSecurityBanner(),
    loadQuotasData(),
    loadMonthlyAttendanceHistory(defaultMonth),
    loadLeavesData()
  ]);
}

async function loadQuotasData() {
  try {
    const q = await apiRequest("/attendance/quotas");
    const leaveEl = document.getElementById("attLeaveBal");
    const wfhEl = document.getElementById("attWfhBal");
    if (leaveEl && q.leave_balance !== undefined) leaveEl.textContent = `${q.leave_balance} days`;
    if (wfhEl && q.wfh_balance !== undefined) wfhEl.textContent = `${q.wfh_balance} / 2`;
  } catch (_) {}
}

async function loadMonthlyAttendanceHistory(monthStr) {
  const listEl = document.getElementById("monthlyHistoryCards");
  const subEl = document.getElementById("monthlySummarySub");
  if (!listEl) return;

  try {
    const res = await apiRequest(`/attendance/me/history?month=${encodeURIComponent(monthStr)}`);
    const records = res?.records || [];

    if (subEl) {
      subEl.innerHTML = `Total: <strong class="text-gray-900">${_fmtHrsPretty(res.total_hours || 0)}</strong> across <strong class="text-gray-900">${res.present_days || 0} day(s)</strong>`;
    }

    const todayIso = new Date().toISOString().split("T")[0];
    const todayRec = records.find(r => r.date === todayIso);
    if (todayRec) {
      const hrsEl = document.getElementById("attTabHours");
      const timerEl = document.getElementById("attTabTimer");
      if (hrsEl) hrsEl.textContent = `${Number(todayRec.total_hours || 0).toFixed(2)} hrs logged`;
      if (timerEl) timerEl.textContent = _fmtHrsPretty(todayRec.total_hours);
    }

    if (!records.length) {
      listEl.innerHTML = `
        <div class="py-8 text-center rounded-2xl bg-[#F9FBFA] border border-dashed border-[#DCE5DF]"><p class="text-xs font-medium text-gray-600">No check-ins logged in ${monthStr}</p><p class="text-[11px] text-gray-400 mt-1">Click Check in on the right panel to start tracking your shift.</p></div>
      `;
      return;
    }

    const fmtClock = (iso) => {
      if (!iso) return `<span class="text-emerald-700 font-semibold">Active Shift</span>`;
      const s = iso.endsWith("Z") ? iso : iso + "Z";
      return new Date(s).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    };

    const fmtDate = (dStr) => {
      const d = new Date(dStr + "T00:00:00");
      return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    };

    const statusStyles = {
      PRESENT: "bg-[#E6F4EA] text-[#1E6B52]",
      HALF_DAY: "bg-amber-50 text-amber-700",
      ON_LEAVE: "bg-purple-50 text-purple-700",
      ABSENT: "bg-red-50 text-red-700"
    };

    listEl.innerHTML = records.map(r => {
      const hrs = Number(r.total_hours || 0);
      const isLive = !r.punch_out && Boolean(r.punch_in);
      const pct = Math.min(100, Math.round((hrs / 8) * 100));
      const cleanNote = r.notes && r.notes !== "Checked in via Zenwork" ? r.notes : "";

      return `
        <div class="p-3.5 sm:p-4 rounded-2xl border border-[#E6ECE8] bg-[#FCFDFC] hover:border-[#C5D8CE] transition"><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"><div class="space-y-2 min-w-0"><div class="flex flex-wrap items-center gap-2"><span class="text-sm font-semibold text-gray-900">${fmtDate(r.date)}</span><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusStyles[r.status] || "bg-gray-100 text-gray-700"}">
                  ${(r.status || "PRESENT").replace("_", " ")}
                </span>
                ${isWknd ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">Weekend</span>` : ""}
            ${isLive ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"> Live</span>` : ""}
              </div><div class="flex flex-wrap items-center gap-2 text-xs text-gray-600"><span class="px-2.5 py-1 rounded-lg bg-white border border-[#E6ECE8] font-medium whitespace-nowrap">
                  In: <strong class="text-gray-900">${fmtClock(r.punch_in)}</strong></span><span class="text-gray-400">&rarr;</span><span class="px-2.5 py-1 rounded-lg bg-white border border-[#E6ECE8] font-medium whitespace-nowrap">
                  Out: ${fmtClock(r.punch_out)}
                </span>
                ${cleanNote ? `<span class="px-2.5 py-1 rounded-lg bg-[#F4F8F6] text-[11px] text-[#1E6B52] font-medium truncate max-w-xs">${cleanNote}</span>` : ""}
              </div></div><div class="sm:text-right sm:min-w-[145px] pt-2 sm:pt-0 border-t sm:border-t-0 border-[#F0F4F2] shrink-0"><div class="flex sm:justify-end items-baseline gap-1.5"><span ${isLive ? 'id="liveShiftRowTimer"' : ''} class="text-base font-bold text-[#1E6B52] tabular-nums">${_fmtHrsPretty(hrs)}</span><span class="text-[11px] text-gray-400">/ 8h</span></div><div class="w-full sm:w-32 h-1.5 bg-gray-100 rounded-full overflow-hidden mt-1.5 sm:ml-auto"><div ${isLive ? 'id="liveShiftRowBar"' : ''} class="h-full bg-[#1E6B52] rounded-full transition-all" style="width: ${pct}%"></div></div></div></div></div>
      `;
    }).join("");

    if (typeof window.__zenTickLiveClock === "function") window.__zenTickLiveClock();
  } catch (err) {
    listEl.innerHTML = `<p class="py-5 text-center text-xs text-red-500">Could not load attendance log: ${err.message || ""}</p>`;
  }
}

function setLeaveTabFilter(filterKey) {
  currentLeaveFilter = filterKey;
  document.querySelectorAll(".leave-tab-btn").forEach(btn => {
    btn.classList.remove("bg-[#EBF3EF]", "text-[#1E6B52]", "font-semibold");
    btn.classList.add("text-gray-500");
  });
  const active = document.getElementById(`leave-tab-${filterKey}`);
  if (active) {
    active.classList.add("bg-[#EBF3EF]", "text-[#1E6B52]", "font-semibold");
    active.classList.remove("text-gray-500");
  }
  renderLeavesCards();
}

async function loadLeavesData() {
  try {
    const leaves = await apiRequest("/attendance/leaves");
    cachedLeavesList = Array.isArray(leaves) ? leaves : [];

    const todayStr = new Date().toISOString().split("T")[0];
    const activeWfh = cachedLeavesList.find(
      l => l.leave_type === "WFH" && l.status === "APPROVED" && l.start_date <= todayStr && l.end_date >= todayStr
    );
    const modeEl = document.getElementById("attTabMode");
    if (modeEl && activeWfh) modeEl.textContent = "WFH";

    renderLeavesCards();
  } catch (err) {
    console.error(err);
  }
}

function renderLeavesCards() {
  const listEl = document.getElementById("leavesCardsList");
  if (!listEl) return;

  const filtered = cachedLeavesList.filter(item => {
    if (currentLeaveFilter === "ALL") return true;
    if (currentLeaveFilter === "WFH") return item.leave_type === "WFH";
    return item.leave_type !== "WFH";
  });

  if (!filtered.length) {
    listEl.innerHTML = `
      <div class="py-7 text-center rounded-2xl bg-[#F9FBFA] border border-dashed border-[#DCE5DF]"><p class="text-xs text-gray-500">No requests in this view.</p></div>
    `;
    return;
  }

  const canApprove = Boolean(
    currentUser && (currentUser.role_tier === "MANAGER" || currentUser.role_tier === "HR")
  );

  const statusBadges = {
    PENDING: "bg-amber-50 text-amber-700 border border-amber-200",
    APPROVED: "bg-[#E6F4EA] text-[#1E6B52]",
    REJECTED: "bg-red-50 text-red-700"
  };

  listEl.innerHTML = filtered.map(item => {
    const applicantName = item.applicant ? item.applicant.full_name : `Member #${item.user_id}`;
    const isWfh = item.leave_type === "WFH";
    const categoryChip = isWfh
      ? `<span class="px-2 py-0.5 rounded-md bg-[#EBF3EF] text-[#1E6B52] font-semibold text-[10px]">WFH</span>`
      : `<span class="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 font-semibold text-[10px]">${item.leave_type}</span>`;

    return `
      <div class="p-3.5 rounded-2xl border border-[#E6ECE8] bg-[#FCFDFC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"><div class="space-y-1 min-w-0"><div class="flex flex-wrap items-center gap-2"><span class="text-xs font-semibold text-gray-900">${applicantName}</span>
            ${categoryChip}
            <span class="text-[11px] text-gray-500 font-medium">${item.start_date} &rarr; ${item.end_date} (${item.days_count}d)</span></div><p class="text-xs text-gray-600 truncate">${item.reason}</p></div><div class="flex items-center justify-between sm:justify-end gap-2 shrink-0"><span class="px-2.5 py-1 rounded-full text-[10px] font-semibold ${statusBadges[item.status] || "bg-gray-100 text-gray-600"}">
            ${item.status}
          </span>
          ${(canApprove && item.status === "PENDING") ? `
            <button onclick="reviewLeaveAction(${item.id}, 'APPROVED')" class="px-3 py-1.5 rounded-xl bg-[#1E6B52] text-white text-[11px] font-semibold hover:bg-[#15523E] cursor-pointer">Approve</button><button onclick="reviewLeaveAction(${item.id}, 'REJECTED')" class="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-[11px] font-semibold hover:bg-red-100 cursor-pointer">Reject</button>
          ` : (currentUser?.role_tier === "ADMIN" && item.status === "PENDING") ? `
            <span class="text-[10px] text-gray-400">Manager / HR</span>
          ` : ""}
        </div></div>
    `;
  }).join("");
}

async function reviewLeaveAction(requestId, status) {
  try {
    await apiRequest(`/attendance/leaves/${requestId}/review`, "PATCH", { status });
    await Promise.all([loadLeavesData(), loadQuotasData()]);
  } catch (err) {
    alert(err.message);
  }
}

function zenApplyPunchState(att) {
  const btn = document.getElementById("punchActionBtn");
  const mBtn = document.getElementById("mobileCheckInBtn");
  const statusLabel = document.getElementById("shiftStatusLabel");
  const pulseDot = document.getElementById("livePulseDot");
  if (!btn && !mBtn) return;

  if (!att) {
    btn.textContent = "Check in";
    btn.disabled = false;
    btn.removeAttribute("disabled");
    btn.classList.remove("opacity-60", "cursor-not-allowed");
    if (statusLabel) statusLabel.textContent = "Not checked in";
    if (pulseDot) pulseDot.className = "w-1.5 h-1.5 rounded-full bg-gray-400";
  } else if (!att.punch_out) {
    btn.textContent = "Check out";
    btn.disabled = false;
    btn.removeAttribute("disabled");
    btn.classList.remove("opacity-60", "cursor-not-allowed");
    if (statusLabel) statusLabel.textContent = "Checked in";
    if (pulseDot) pulseDot.className = "w-1.5 h-1.5 rounded-full bg-[#1E6B52] animate-pulse";
  } else {
    if (btn) {
      btn.textContent = "Shift Completed";
      btn.disabled = true;
      btn.setAttribute("disabled", "true");
      btn.classList.add("opacity-60", "cursor-not-allowed");
    }
    if (mBtn) {
      mBtn.textContent = "Completed";
      mBtn.disabled = true;
      mBtn.setAttribute("disabled", "true");
    }
    if (statusLabel) statusLabel.textContent = "Checked out for today";
    if (pulseDot) pulseDot.className = "w-1.5 h-1.5 rounded-full bg-gray-400";
  }
}

// __zenAttendanceWeeklyPagination
let zenAttWeekOffset = 0;
let zenSelectedAttDate = null;
let zenWeekExtended = false;
let zenCachedWeekDays = [];

function getAttWeekBounds(offset = 0) {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon + offset * 7, 0, 0, 0, 0);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
  return { start, end };
}

function formatAttWeekMeta(offset) {
  const { start, end } = getAttWeekBounds(offset);
  const opts = { month: "short", day: "numeric" };
  const range = `${start.toLocaleDateString("en-US", opts)} - ${end.toLocaleDateString("en-US", { ...opts, year: "numeric" })}`;
  if (offset === 0) return { title: "This Week", range };
  if (offset === -1) return { title: "Previous Week", range };
  if (offset === 1) return { title: "Next Week", range };
  return { title: offset < 0 ? `${Math.abs(offset)} Weeks Ago` : `In ${offset} Weeks`, range };
}

function toIsoLocalDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function shiftAttendanceWeek(delta) {
  zenAttWeekOffset = delta === 0 ? 0 : zenAttWeekOffset + delta;
  zenSelectedAttDate = null;
  loadWeeklyAttendanceHistory();
}

function toggleExtendAttendanceWeek() {
  zenWeekExtended = !zenWeekExtended;
  if (zenWeekExtended) {
    zenSelectedAttDate = null;
  }
  const todayIso = toIsoLocalDate(new Date());
  _zenSyncWeekDayHighlights(todayIso);
  _zenRenderWeekListBody(todayIso);
}

function _zenFmtClock(iso, fallbackText) {
  if (!iso) return `<span class="text-gray-600 font-semibold">${fallbackText || "--:--"}</span>`;
  const s = iso.endsWith("Z") ? iso : iso + "Z";
  return new Date(s).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}


function __zenGetConfiguredWeekendSet(deptName) {
  const mapDay = { MON: 0, MONDAY: 0, TUE: 1, TUESDAY: 1, WED: 2, WEDNESDAY: 2, THU: 3, THURSDAY: 3, FRI: 4, FRIDAY: 4, SAT: 5, SATURDAY: 5, SUN: 6, SUNDAY: 6 };
  let days = ["SUNDAY"];
  try {
    const raw = JSON.parse(localStorage.getItem("zenwork_dept_weekends_v1") || "{}");
    const key = String(deptName || "").trim().toUpperCase();
    const entry = (key && raw[key]) || raw["DEFAULT"] || null;
    if (entry && Array.isArray(entry.weekend_days) && entry.weekend_days.length) {
      days = entry.weekend_days;
    }
  } catch (_) {}
  const set = new Set();
  for (const d of days) {
    const idx = mapDay[String(d || "").trim().toUpperCase()];
    if (idx !== undefined) set.add(idx);
  }
  if (!set.size) set.add(6);
  return set;
}

function __zenIsWeekendDateObj(dateObj) {
  let dept = "DEFAULT";
  try {
    const u = JSON.parse(localStorage.getItem("zenwork_user") || "null");
    const desig = (u && u.designation) || "";
    if (desig.includes("(") && desig.includes(")")) {
      dept = desig.split("(")[1].split(")")[0].trim().toUpperCase() || "DEFAULT";
    }
  } catch (_) {}
  const jsDay = dateObj.getDay(); // 0=Sun..6=Sat
  const pyIdx = jsDay === 0 ? 6 : jsDay - 1; // 0=Mon..6=Sun
  return __zenGetConfiguredWeekendSet(dept).has(pyIdx);
}

function _zenFmtDateLabel(dStr) {
  const d = new Date(dStr + "T00:00:00");
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function _zenBuildDayRowHtml(r, todayIso) {
  const hrs = Number(r.total_hours || 0);
  const isLive = !r.punch_out && Boolean(r.punch_in);
  const isToday = r.date === todayIso;
  const isWknd = __zenIsWeekendDateObj(new Date(r.date + "T00:00:00"));
  const pct = Math.min(100, Math.round((hrs / 8) * 100));
  const statusStyles = {
    PRESENT: "bg-[#E6F4EA] text-[#1E6B52]",
    HALF_DAY: "bg-amber-50 text-amber-700",
    ON_LEAVE: "bg-purple-50 text-purple-700",
    ABSENT: "bg-red-50 text-red-700",
    UPCOMING: "bg-slate-100 text-slate-500",
    NO_LOG: "bg-gray-100 text-gray-500"
  };
  const statusLabel = isLive
    ? "ACTIVE"
    : r.status === "NO_LOG"
    ? "NO PUNCH"
    : (r.status || "PRESENT").replace("_", " ");

  const rowBorder = isLive || isToday
    ? "border-[#1E6B52]/60 bg-[#FCFDFC]"
    : "border-[#E6ECE8] bg-[#FCFDFC]";

  const noteBadge = r.notes && r.notes !== "Checked in via Zenwork"
    ? `<span class="px-2 py-0.5 rounded-md bg-[#F2F8F5] text-[11px] text-[#1E6B52] font-medium">${r.notes}</span>`
    : "";

  return `
    <div class="p-3.5 rounded-2xl border ${rowBorder}">
      <div class="flex flex-col gap-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-sm font-bold text-gray-900">${_zenFmtDateLabel(r.date)}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusStyles[r.status] || "bg-gray-100 text-gray-700"}">
              ${statusLabel}
            </span>
            ${noteBadge}
          </div>
          <div class="flex items-baseline gap-1.5">
            <span ${isLive ? 'id="liveShiftRowTimer"' : ''} class="text-sm font-extrabold text-[#1E6B52] tabular-nums">${_fmtHrsPretty(hrs)}</span>
            <span class="text-[11px] text-gray-400">/ 8h</span>
          </div>
        </div>

        <div class="flex items-center justify-between gap-3 text-xs text-gray-600">
          <span class="px-2.5 py-1 rounded-lg bg-white border border-[#E6ECE8] font-medium">
            In: <strong class="text-gray-900">${r.punch_in ? _zenFmtClock(r.punch_in) : "--:--"}</strong>
          </span>
          <span class="px-2.5 py-1 rounded-lg bg-white border border-[#E6ECE8] font-medium">
            Out: ${r.punch_out ? _zenFmtClock(r.punch_out) : _zenFmtClock(null, isLive ? "Active Shift" : "--:--")}
          </span>
        </div>

        <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
          <div ${isLive ? 'id="liveShiftRowBar"' : ''} class="h-full bg-[#1E6B52] rounded-full transition-all" style="width: ${pct}%"></div>
        </div>
      </div>
    </div>
  `;
}

function _zenSyncWeekDayHighlights(todayIso) {
  document.querySelectorAll("[data-zen-week-day]").forEach((btn) => {
    const dIso = btn.getAttribute("data-zen-week-day");
    const isSelected = !zenWeekExtended && zenSelectedAttDate === dIso;
    const isToday = dIso === todayIso;
    btn.classList.toggle("ring-2", isSelected);
    btn.classList.toggle("ring-[#1E6B52]", isSelected);
    btn.classList.toggle("bg-[#EBF3EF]", isSelected);
    btn.classList.toggle("border-[#1E6B52]", isSelected || isToday);
  });

  const extBtn = document.getElementById("zenExtendWeekBtn");
  if (extBtn) {
    extBtn.textContent = zenWeekExtended ? "Collapse Week" : "Extend Week";
    extBtn.classList.toggle("bg-[#1E6B52]", zenWeekExtended);
    extBtn.classList.toggle("text-white", zenWeekExtended);
    extBtn.classList.toggle("bg-white", !zenWeekExtended);
    extBtn.classList.toggle("text-[#1E6B52]", !zenWeekExtended);
  }
}

function _zenRenderWeekListBody(todayIso) {
  const bodyEl = document.getElementById("zenWeekRowsContainer");
  if (!bodyEl) return;

  if (zenWeekExtended) {
    bodyEl.innerHTML = `
      <div class="space-y-2">
        ${zenCachedWeekDays.map((r) => _zenBuildDayRowHtml(r, todayIso)).join("")}
      </div>
    `;
    if (typeof window.__zenTickLiveClock === "function") window.__zenTickLiveClock();
    return;
  }

  if (zenSelectedAttDate) {
    const picked = zenCachedWeekDays.find((d) => d.date === zenSelectedAttDate);
    if (picked) {
      bodyEl.innerHTML = `
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2 px-1">
            <span class="text-xs font-semibold text-gray-600">Selected Date Attendance</span>
            <button type="button" onclick="selectAttendanceWeekDay(null)"
              class="text-xs font-semibold text-[#1E6B52] hover:underline cursor-pointer">Hide</button>
          </div>
          ${_zenBuildDayRowHtml(picked, todayIso)}
        </div>
      `;
      if (typeof window.__zenTickLiveClock === "function") window.__zenTickLiveClock();
      return;
    }
  }

  // Default collapsed state: compact space, no full week rows until a date is tapped or Extend Week is clicked
  bodyEl.innerHTML = `
    <div class="px-3.5 py-2.5 rounded-xl bg-[#F9FBFA] border border-dashed border-[#DCE5DF] flex items-center justify-between gap-2 text-xs text-gray-500">
      <span>Tap any date above to view its attendance, or click <strong>Extend Week</strong>.</span>
    </div>
  `;
}

function selectAttendanceWeekDay(isoDate) {
  if (!isoDate || (!zenWeekExtended && zenSelectedAttDate === isoDate)) {
    zenSelectedAttDate = null;
  } else {
    zenWeekExtended = false;
    zenSelectedAttDate = isoDate;
  }

  const todayIso = toIsoLocalDate(new Date());
  _zenSyncWeekDayHighlights(todayIso);
  _zenRenderWeekListBody(todayIso);
}

window.selectAttendanceWeekDay = selectAttendanceWeekDay;
window.toggleExtendAttendanceWeek = toggleExtendAttendanceWeek;

async function loadWeeklyAttendanceHistory() {
  const listEl = document.getElementById("monthlyHistoryCards");
  const subEl = document.getElementById("monthlySummarySub");
  if (!listEl) return;

  const { start, end } = getAttWeekBounds(zenAttWeekOffset);
  const meta = formatAttWeekMeta(zenAttWeekOffset);
  const m1 = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`;
  const m2 = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}`;
  const months = m1 === m2 ? [m1] : [m1, m2];

  const weekNavHtml = `
    <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E6ECE8] mb-3">
      <div class="flex items-center gap-2">
        <button type="button" onclick="shiftAttendanceWeek(-1)" aria-label="Previous week"
          class="w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-900 font-extrabold text-sm flex items-center justify-center cursor-pointer">&lt;</button>
        <div>
          <div class="text-xs font-bold text-gray-900 leading-tight">${meta.title}</div>
          <div class="text-[11px] text-gray-500">${meta.range}</div>
        </div>
        <button type="button" onclick="shiftAttendanceWeek(1)" aria-label="Next week"
          class="w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-900 font-extrabold text-sm flex items-center justify-center cursor-pointer">&gt;</button>
      </div>
      <div class="flex items-center gap-2">
        ${zenAttWeekOffset !== 0
          ? `<button type="button" onclick="shiftAttendanceWeek(0)" class="px-3 py-1 rounded-full border border-[#1E6B52] text-[#1E6B52] text-[11px] font-bold cursor-pointer">This Week</button>`
          : ""}
        <button type="button" id="zenExtendWeekBtn" onclick="toggleExtendAttendanceWeek()"
          class="px-3 py-1 rounded-xl border border-[#1E6B52] ${zenWeekExtended ? "bg-[#1E6B52] text-white" : "bg-white text-[#1E6B52]"} text-[11px] font-bold cursor-pointer transition">
          ${zenWeekExtended ? "Collapse Week" : "Extend Week"}
        </button>
      </div>
    </div>
  `;

  try {
    const responses = await Promise.all(
      months.map((m) => apiRequest(`/attendance/me/history?month=${encodeURIComponent(m)}`).catch(() => ({ records: [] })))
    );
    const allRecs = responses.flatMap((r) => r?.records || []);
    const recByDate = new Map();
    allRecs.forEach((r) => {
      if (r?.date) recByDate.set(r.date, r);
    });

    const todayIso = toIsoLocalDate(new Date());
    const weekDays = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const iso = toIsoLocalDate(d);
      const existing = recByDate.get(iso);
      if (existing) {
        weekDays.push({ ...existing, _dateObj: d, _isPlaceholder: false });
      } else {
        const isFuture = iso > todayIso;
        weekDays.push({
          date: iso,
          status: isFuture ? "UPCOMING" : "NO_LOG",
          punch_in: null,
          punch_out: null,
          total_hours: 0,
          _dateObj: d,
          _isPlaceholder: true,
          _isFuture: isFuture
        });
      }
    }

    zenCachedWeekDays = weekDays;
    if (zenSelectedAttDate && !weekDays.some((d) => d.date === zenSelectedAttDate)) {
      zenSelectedAttDate = null;
    }

    const loggedDaysCount = weekDays.filter((r) => !r._isPlaceholder || r.punch_in).length;
    const weekTotalHrs = weekDays.reduce((sum, r) => sum + (Number(r.total_hours) || 0), 0);

    if (subEl) {
      subEl.innerHTML = `${meta.title}: <strong class="text-gray-900">${_fmtHrsPretty(weekTotalHrs)}</strong> logged across <strong class="text-gray-900">${loggedDaysCount} / 7 day(s)</strong>`;
    }

    const todayRec = allRecs.find((r) => r.date === todayIso);
    if (todayRec) {
      const hrsEl = document.getElementById("attTabHours");
      const timerEl = document.getElementById("attTabTimer");
      if (hrsEl) hrsEl.textContent = `${Number(todayRec.total_hours || 0).toFixed(2)} hrs logged`;
      if (timerEl) timerEl.textContent = _fmtHrsPretty(todayRec.total_hours);
    }

    const weekStripHtml = `
      <div class="grid grid-cols-7 gap-1.5 mb-2.5">
        ${weekDays.map((d) => {
          const isToday = d.date === todayIso;
          const isWkndDay = __zenIsWeekendDateObj(d._dateObj);
          const isSelected = !zenWeekExtended && zenSelectedAttDate === d.date;
          const dayShort = d._dateObj.toLocaleDateString("en-US", { weekday: "short" });
          const dayNum = d._dateObj.getDate();
          const cardCls = isSelected
            ? "bg-[#EBF3EF] border-[#1E6B52] ring-2 ring-[#1E6B52] text-gray-900"
            : isToday
            ? "bg-[#F2F8F5] border-[#1E6B52] text-gray-900"
            : d._isPlaceholder
            ? "bg-[#F9FBFA] border-[#ECEFEF] text-gray-500 hover:border-[#C5D8CE]"
            : "bg-white border-[#E6ECE8] text-gray-800 hover:border-[#C5D8CE]";

          return `
            <button type="button" data-zen-week-day="${d.date}" onclick="selectAttendanceWeekDay('${d.date}')"
              class="px-2 py-2.5 rounded-xl border ${cardCls} text-center cursor-pointer transition">
              <div class="text-[10px] font-bold uppercase tracking-wide">${dayShort}</div>
              <div class="text-xs font-extrabold mt-0.5">${dayNum}</div>
              ${isWkndDay ? `<div class="text-[9px] font-bold text-amber-700 mt-0.5">Weekend</div>` : "" }
            </button>
          `;
        }).join("")}
      </div>
    `;

    listEl.innerHTML = weekNavHtml + weekStripHtml + `<div id="zenWeekRowsContainer"></div>`;
    _zenSyncWeekDayHighlights(todayIso);
    _zenRenderWeekListBody(todayIso);
  } catch (err) {
    listEl.innerHTML = weekNavHtml + `<p class="py-4 text-center text-xs text-red-500">Could not load attendance log.</p>`;
  }
}

window.loadMonthlyAttendanceHistory = () => loadWeeklyAttendanceHistory();

function openLeaveModal(defaultType = "CASUAL") {
  const modal = document.getElementById("leaveModal");
  const select = document.getElementById("leaveType");
  if (select) select.value = defaultType;
  if (modal) modal.classList.remove("hidden");
}

function closeLeaveModal() {
  document.getElementById("leaveModal")?.classList.add("hidden");
}

async function handleLeaveSubmit(e) {
  e.preventDefault();
  const payload = {
    leave_type: document.getElementById("leaveType").value,
    start_date: document.getElementById("leaveStartDate").value,
    end_date: document.getElementById("leaveEndDate").value,
    reason: document.getElementById("leaveReason").value.trim()
  };

  try {
    await apiRequest("/attendance/leaves", "POST", payload);
    closeLeaveModal();
    e.target.reset();
    if (typeof showToast === "function") {
      showToast("Leave / WFH request submitted.", "success");
    }
    await Promise.all([loadLeavesData(), loadQuotasData()]);
  } catch (err) {
    if (typeof showToast === "function") {
      showToast("Failed to submit: " + err.message, "error");
    } else {
      alert("Failed to submit: " + err.message);
    }
  }
}

function ensureRegularizeModal() {
  if (document.getElementById("regularizeModal")) return;

  const modal = document.createElement("div");
  modal.id = "regularizeModal";
  modal.className = "hidden fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50";
  modal.innerHTML = `
    <div class="bg-white rounded-2xl border border-[#E6ECE8] w-full max-w-md p-5 sm:p-6 shadow-xl">
      <div class="flex items-center justify-between mb-4">
        <div>
          <h3 class="text-base font-semibold text-gray-900">Attendance Regularization</h3>
          <p class="text-[11px] text-gray-500 mt-0.5">Request correction for a missed punch-in or punch-out.</p>
        </div>
        <button type="button" onclick="closeRegularizeModal()" class="text-gray-400 hover:text-gray-700 text-lg cursor-pointer">&times;</button>
      </div>
      <form id="regularizeForm" class="space-y-3.5 text-xs">
        <div>
          <label class="block font-medium text-gray-700 mb-1">Attendance Date</label>
          <input type="date" id="regDate" required class="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-[#1E6B52] focus:outline-none">
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block font-medium text-gray-700 mb-1">Punch In Time</label>
            <input type="time" id="regPunchIn" required class="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-[#1E6B52] focus:outline-none">
          </div>
          <div>
            <label class="block font-medium text-gray-700 mb-1">Punch Out Time</label>
            <input type="time" id="regPunchOut" required class="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-[#1E6B52] focus:outline-none">
          </div>
        </div>
        <div>
          <label class="block font-medium text-gray-700 mb-1">Reason for Regularization</label>
          <textarea id="regReason" rows="2" required placeholder="e.g. Missed check-out due to network drop or client call..."
            class="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-[#1E6B52] focus:outline-none"></textarea>
        </div>
        <div class="pt-2 flex justify-end gap-2">
          <button type="button" onclick="closeRegularizeModal()" class="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 cursor-pointer">Cancel</button>
          <button type="submit" class="px-4 py-2 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white font-semibold cursor-pointer">Submit Request</button>
        </div>
      </form>
    </div>
  `;

  document.body.appendChild(modal);
  document.getElementById("regularizeForm").addEventListener("submit", handleRegularizeSubmit);
}

function openRegularizeModal() {
  ensureRegularizeModal();
  const dateInput = document.getElementById("regDate");
  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().split("T")[0];
  }
  document.getElementById("regularizeModal")?.classList.remove("hidden");
}

function closeRegularizeModal() {
  document.getElementById("regularizeModal")?.classList.add("hidden");
}

async function handleRegularizeSubmit(e) {
  e.preventDefault();
  const dateVal = document.getElementById("regDate").value;
  const inTime = document.getElementById("regPunchIn").value;
  const outTime = document.getElementById("regPunchOut").value;
  const reasonVal = document.getElementById("regReason").value.trim();

  const payload = {
    date: dateVal,
    punch_in: `${dateVal}T${inTime}:00`,
    punch_out: `${dateVal}T${outTime}:00`,
    reason: reasonVal
  };

  try {
    await apiRequest("/attendance/regularize", "POST", payload);
    closeRegularizeModal();
    e.target.reset();
    if (typeof showToast === "function") {
      showToast("Regularization request submitted for review.", "success");
    } else {
      alert("Regularization request submitted for review.");
    }
    if (typeof loadWeeklyAttendanceHistory === "function") {
      await loadWeeklyAttendanceHistory();
    }
  } catch (err) {
    if (typeof showToast === "function") {
      showToast("Failed to submit regularization: " + err.message, "error");
    } else {
      alert("Failed to submit regularization: " + err.message);
    }
  }
}

window.openLeaveModal = openLeaveModal;
window.closeLeaveModal = closeLeaveModal;
window.handleLeaveSubmit = handleLeaveSubmit;
window.openRegularizeModal = openRegularizeModal;
window.closeRegularizeModal = closeRegularizeModal;

async function __zenToggleWeeklyNotifPanel(e) {
  if (e) e.stopPropagation();
  let panel = document.getElementById("zenWeeklyNotifPopover");
  if (panel) {
    panel.remove();
    return;
  }
  panel = document.createElement("div");
  panel.id = "zenWeeklyNotifPopover";
  panel.style.cssText = "position:fixed;top:64px;right:24px;z-index:11000;width:340px;max-width:92vw;background:#fff;border:1px solid #E2E8F0;border-radius:16px;box-shadow:0 20px 45px rgba(15,23,42,0.16);padding:14px;font-size:12px;";
  panel.innerHTML = `<div style="font-weight:700;margin-bottom:8px;">Notifications</div><div style="color:#64748B;">Checking alerts...</div>`;
  document.body.appendChild(panel);

  let items = [];
  try {
    const res = await apiRequest("/attendance/weekly-hours-notifications");
    if (res && Array.isArray(res.notifications)) items = res.notifications;
  } catch (_) {}

  if (!items.length) {
    panel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><b>Notifications</b><button type="button" onclick="document.getElementById('zenWeeklyNotifPopover')?.remove()" style="border:none;background:none;cursor:pointer;font-weight:700;">&times;</button></div><p style="margin:0;color:#64748B;">No weekly hours shortfall alerts.</p>`;
    return;
  }

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <b>Weekly Hours Alerts (${items.length})</b>
      <button type="button" onclick="document.getElementById('zenWeeklyNotifPopover')?.remove()" style="border:none;background:none;cursor:pointer;font-weight:700;">&times;</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;max-height:280px;overflow:auto;">
      ${items.slice(-8).reverse().map(n => `
        <div style="padding:10px;border-radius:10px;background:#FFFBEB;border:1px solid #FDE68A;">
          <div style="font-weight:700;color:#92400E;">${n.title || "Weekly Login Hours Alert"}</div>
          <div style="color:#78350F;margin-top:3px;">${n.message || ""}</div>
        </div>
      `).join("")}
    </div>
  `;
}

document.addEventListener("DOMContentLoaded", () => {
  const bellBtn = document.querySelector('button.icon-btn[title="Notifications"]');
  if (bellBtn && !bellBtn.dataset.zenWkndBound) {
    bellBtn.dataset.zenWkndBound = "1";
    bellBtn.addEventListener("click", __zenToggleWeeklyNotifPanel);
  }
});

async function __zenRenderTeamWeeklyHoursCard() {
  const card = document.getElementById("zenTeamWeeklyHoursCard");
  const bodyEl = document.getElementById("zenTeamWklyBody");
  const subEl = document.getElementById("zenTeamWklySub");
  const badgeEl = document.getElementById("zenTeamWklyScopeBadge");
  if (!card || !bodyEl) return;

  const role = String((typeof currentUser !== "undefined" && currentUser && currentUser.role_tier) || "").toUpperCase();
  const canViewTeam = ["ADMIN", "HR", "MANAGER", "TEAM_LEAD", "LEAD"].some(r => role.includes(r));
  if (!canViewTeam) {
    card.classList.add("hidden");
    return;
  }

  card.classList.remove("hidden");
  try {
    const offset = typeof zenAttWeekOffset === "number" ? zenAttWeekOffset : 0;
    const data = await apiRequest(`/attendance/team/weekly-hours?week_offset=${offset}`);
    const members = Array.isArray(data?.members) ? data.members : [];
    if (badgeEl && data?.scope) badgeEl.textContent = data.scope;
    if (subEl) {
      subEl.innerHTML = `Total Logged: <strong class="text-gray-900">${Number(data?.total_logged_hours || 0).toFixed(2)}h</strong> / <strong class="text-gray-900">${Number(data?.total_expected_hours || 0).toFixed(2)}h</strong> &middot; Shortfall Members: <strong class="text-amber-700">${data?.shortfall_members_count || 0}</strong>`;
    }

    if (!members.length) {
      bodyEl.innerHTML = `<p class="py-4 text-center text-gray-400">No subordinates/members in your team weekly hours scope.</p>`;
      return;
    }

    bodyEl.innerHTML = `
      <table class="w-full min-w-[640px] text-left border-collapse">
        <thead>
          <tr class="border-b border-[#F0F4F2] text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            <th class="py-2 pr-3">Member</th>
            <th class="py-2 px-2">Dept</th>
            <th class="py-2 px-2">Weekends</th>
            <th class="py-2 px-2">Logged</th>
            <th class="py-2 px-2">Target</th>
            <th class="py-2 px-2">Shortfall</th>
            <th class="py-2 pl-2 text-right">Status</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[#F0F4F2]">
          ${members.map(m => {
            const sf = Number(m.shortfall_hours || 0);
            const isShort = sf > 0;
            return `
              <tr class="hover:bg-[#F9FBFA]">
                <td class="py-2.5 pr-3">
                  <div class="font-semibold text-gray-900">${m.full_name} ${m.employee_code ? `<span class="text-[10px] font-mono text-gray-500">(${m.employee_code})</span>` : ""}</div>
                  <div class="text-[11px] text-gray-400">${m.email}</div>
                </td>
                <td class="py-2.5 px-2 text-gray-700 font-medium">${m.department}</td>
                <td class="py-2.5 px-2 text-gray-600">${(m.weekend_days || []).map(d => String(d).slice(0,3)).join(", ")}</td>
                <td class="py-2.5 px-2 font-semibold text-gray-900">${Number(m.logged_hours || 0).toFixed(2)}h</td>
                <td class="py-2.5 px-2 text-gray-700">${Number(m.expected_weekly_hours || 0).toFixed(2)}h</td>
                <td class="py-2.5 px-2 font-semibold ${isShort ? "text-red-600" : "text-[#1E6B52]"}">${sf.toFixed(2)}h</td>
                <td class="py-2.5 pl-2 text-right">
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${isShort ? "bg-red-50 text-red-700" : "bg-[#E6F4EA] text-[#1E6B52]"}">
                    ${isShort ? "Shortfall" : "On Track"}
                  </span>
                </td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;
  } catch (err) {
    bodyEl.innerHTML = `<p class="py-3 text-red-500">Could not load team weekly hours: ${err.message || ""}</p>`;
  }
}

window.addEventListener("DOMContentLoaded", () => {
  const origAttRender = window.renderAttendanceSection;
  if (typeof origAttRender === "function" && !origAttRender._zenTeamWklyWrapped) {
    const wrapped = async function () {
      await origAttRender.apply(this, arguments);
      await __zenRenderTeamWeeklyHoursCard();
    };
    wrapped._zenTeamWklyWrapped = true;
    window.renderAttendanceSection = wrapped;
  }
});
