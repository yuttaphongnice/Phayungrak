# โค้ดสำหรับ Google Apps Script (เวอร์ชันอัปเดต)

## สิ่งที่ต้องทำใน Google Sheets ก่อน

1. Sheet ด้านล่างต้องมีชื่อ **`Logs`**, **`Patients`**, **`Alerts`**, **`admin_accounts`**, **`Devices`**
2. Sheet **`Logs`** ต้องมี Header แถวแรก:
   `timestamp`, `mac`, `temp`, `avg_bpm`, `fall`, `lat`, `lng`
3. Sheet **`Patients`** ต้องมี Header แถวแรก:
   `id`, `name`, `age`, `gender`, `bloodType`, `em_name`, `em_phone`, `em_relation`, `address`, `medical_conditions`, `medical_medications`, `medical_allergies`, `medical_notes`, `mac`, `isActive`
4. Sheet **`admin_accounts`** ต้องมี Header แถวแรก:
   `email`, `password`, `name`, `role`, `status`
5. Sheet **`Devices`** ต้องมี Header แถวแรก:
   `id`, `mac`, `name`, `patientId`, `registeredAt`
6. วางโค้ดด้านล่างทับใน Apps Script → **แก้ค่า `API_KEY` ให้เป็นค่าลับของคุณเอง** (ห้ามใช้ค่าตัวอย่างในโค้ดนี้ตรงๆ) → Save → Deploy (New version)
7. **(แนะนำ)** ตั้ง Time-trigger สำหรับ `cleanupOldLogs` ทุกวัน → ดูหัวข้อด้านล่าง
8. **สำคัญ:** เอาค่า `API_KEY` เดียวกันไปใส่ใน Vault (`phayungrak/production/frontend`) ที่ key `VITE_GOOGLE_SCRIPT_API_KEY` ไม่งั้นเว็บจะเชื่อมต่อไม่ได้ (เฉพาะ action ที่เว็บแอปเรียก เช่น login/getPatients/saveAlert ฯลฯ จะถูกปฏิเสธถ้าไม่มี key ที่ถูกต้อง — การเขียน log เซนเซอร์จากตัวไม้เท้า/ESP32 ไม่ได้รับผลกระทบ ไม่ต้องแก้ firmware)

```javascript
const LOGS_SHEET_NAME = "Logs";
const PATIENTS_SHEET_NAME = "Patients";
const ALERTS_SHEET_NAME = "Alerts";
const ADMIN_ACCOUNTS_SHEET_NAME = "admin_accounts";
const DEVICES_SHEET_NAME = "Devices";
const MAX_LOG_ROWS = 129600;   // จำนวนแถวสูงสุดที่ส่งกลับ frontend (15 วัน x ข้อมูลทุก 10 วิ = 15*24*60*6)
const LOG_RETENTION_DAYS = 15; // เก็บ log ย้อนหลังกี่วัน

// ต้องตรงกับ VITE_GOOGLE_SCRIPT_API_KEY ใน Vault (phayungrak/production/frontend) — สร้างค่าสุ่มยาวๆ ของคุณเอง
// (เช่นรันคำสั่ง: node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))")
// ห้าม commit ค่าจริงลง git และห้ามแชร์ URL ของ Web App นี้ให้ใครนอกทีม
const API_KEY = "REPLACE_WITH_YOUR_OWN_LONG_RANDOM_SECRET";

// action ที่มาจากเว็บแอปเท่านั้น (ต้องมี apiKey ที่ถูกต้อง) — ตัวไม้เท้า/ESP32 ที่เขียน log เซนเซอร์
// ส่ง request แบบไม่มี "type" เลย จึงไม่ตรงกับ list นี้และไม่ต้องแก้ firmware อะไร
const WEB_APP_ACTIONS = [
  "login", "getLogs", "getPatients", "getAlerts", "getAdmins", "getDevices",
  "savePatient", "saveAlert", "saveAdmin", "saveDevice",
  "deletePatient", "deleteAdmin", "deleteDevice"
];

function doPost(e) {
  try {
    const rawData = e.postData.contents;
    const body = JSON.parse(rawData);

    // ── ตรวจสอบ API key เฉพาะ action ที่เว็บแอปเป็นคนเรียก (ดูรายการใน WEB_APP_ACTIONS) ──
    if (WEB_APP_ACTIONS.indexOf(body.type) !== -1 && body.apiKey !== API_KEY) {
      return json({ success: false, error: "Unauthorized" });
    }

    // ── AUTH (ตรวจสอบจาก Sheet admin_accounts รองรับหลายบัญชี) ──
    if (body.type === "login") {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ADMIN_ACCOUNTS_SHEET_NAME)
                 || SpreadsheetApp.getActiveSpreadsheet().getSheetByName("accounts");
      if (!sheet) {
        return json({ success: false, error: "ไม่พบ Sheet บัญชีผู้ใช้ (admin_accounts)" });
      }

      const data = sheet.getDataRange().getValues();
      if (data.length <= 1) {
        return json({ success: false, error: "ไม่มีข้อมูลบัญชีผู้ใช้ในระบบ" });
      }

      const headers = data[0].map(h => String(h).trim().toLowerCase());
      const emailIdx = headers.indexOf("email");
      const passIdx = headers.indexOf("password");
      const nameIdx = headers.indexOf("name");
      const roleIdx = headers.indexOf("role");
      const statusIdx = headers.indexOf("status");

      if (emailIdx === -1 || passIdx === -1) {
        return json({ success: false, error: "โครงสร้าง Sheet ไม่ถูกต้อง (ต้องมีคอลัมน์ email และ password)" });
      }

      const reqEmail = String(body.email || "").trim().toLowerCase();
      const reqPass = String(body.password || "").trim();

      for (let i = 1; i < data.length; i++) {
        const row = data[i];
        const rowEmail = String(row[emailIdx] || "").trim();
        const rowPass = String(row[passIdx] || "").trim();

        if (rowEmail.toLowerCase() === reqEmail && rowPass === reqPass) {
          const status = statusIdx > -1 ? String(row[statusIdx] || "active").trim() : "active";
          if (status.toLowerCase() === "inactive" || status.toLowerCase() === "suspended") {
            return json({ success: false, error: "บัญชีนี้ถูกปิดการใช้งาน" });
          }

          return json({
            success: true,
            user: {
              email: rowEmail,
              name: nameIdx > -1 ? String(row[nameIdx] || "").trim() : "",
              role: roleIdx > -1 ? String(row[roleIdx] || "").trim() : "",
              status: status
            }
          });
        }
      }

      return json({ success: false, error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
    }

    // ── READ ──
    if (body.type === "getLogs") {
      const days = Number(body.days) || LOG_RETENTION_DAYS;
      return json(getRecentLogs(days, body.mac));
    }
    if (body.type === "getPatients") return json(getSheetData(PATIENTS_SHEET_NAME));
    if (body.type === "getAlerts") return json(getSheetData(ALERTS_SHEET_NAME));
    if (body.type === "getAdmins") return json(getAdminAccounts());
    if (body.type === "getDevices") return json(getSheetData(DEVICES_SHEET_NAME));

    // ── WRITE ──
    if (body.type === "savePatient") return json(savePatient(body.data));
    if (body.type === "saveAlert") return json(saveAlert(body.data));
    if (body.type === "saveAdmin") return json(saveAdminAccount(body.data));
    if (body.type === "saveDevice") return json(saveDevice(body.data));

    // ── DELETE: ลบผู้ป่วย / ลบ Admin / ลบอุปกรณ์ ──
    if (body.type === "deletePatient" && body.id) {
      deletePatient(body.id);
      return json({ success: true, type: "deletePatient" });
    }
    if (body.type === "deleteAdmin" && body.id) {
      deleteAdminAccount(body.id);
      return json({ success: true, type: "deleteAdmin" });
    }
    if (body.type === "deleteDevice" && body.id) {
      deleteDevice(body.id);
      return json({ success: true, type: "deleteDevice" });
    }

    // ── WRITE: บันทึก BLE Sensor Log (จากตัวไม้เท้า/ESP32 โดยตรง) ──
    // หมายเหตุ: เส้นทางนี้ไม่อยู่ใน WEB_APP_ACTIONS จึงไม่ต้องมี apiKey — ปล่อยไว้ตามเดิม
    // เพราะตัวไม้เท้าไม่มีทางแนบ apiKey ได้โดยไม่แก้ firmware
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LOGS_SHEET_NAME);
    if (!sheet) return json({ success: false, error: "Sheet 'Logs' not found." });

    sheet.appendRow([
      body.timestamp || new Date().toISOString(),
      body.mac || "",
      body.temp || 0,
      body.avg_bpm || 0,
      body.fall || "ปกติ",
      body.lat || 0,
      body.lng || 0
    ]);
    return json({ success: true });

  } catch(err) {
    return json({ success: false, error: err.toString() });
  }
}

function doGet(e) {
  return json({ status: "ok", message: "Phayungrak API is running" });
}

function json(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// ดึงข้อมูลทุก column เป็น object
function getSheetData(sheetName) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0];
  return data.slice(1).map(row => {
    let obj = {};
    headers.forEach((h, i) => { obj[h] = row[i]; });
    return obj;
  });
}

/**
 * ดึงข้อมูล Log ย้อนหลังตามจำนวนวันที่กำหนด (ค่าเริ่มต้น 15 วัน)
 * กรองตาม cutoff date เพื่อให้ได้ข้อมูลครบตามช่วงเวลา
 */
function getRecentLogs(days = LOG_RETENTION_DAYS, targetMac = null) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LOGS_SHEET_NAME);
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return []; // มีแค่ header หรือว่าง

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);

  const rows = [];
  // วนลูปจากแถวล่าสุดย้อนขึ้นไป
  for (let i = data.length - 1; i >= 1; i--) {
    const row = data[i];
    const rowDate = new Date(row[0]); // คอลัมน์ timestamp
    
    // ข้ามแถวที่เก่ากว่า cutoff
    if (rowDate < cutoff) continue;

    let obj = {};
    headers.forEach((h, idx) => { obj[h] = row[idx]; });

    if (!targetMac || obj.mac === targetMac) {
      rows.push(obj);
    }

    if (rows.length >= MAX_LOG_ROWS) break;
  }

  return rows.reverse(); // เรียงจากเก่าไปใหม่ตามลำดับเวลา
}

function savePatient(patientData) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PATIENTS_SHEET_NAME);
  if (!sheet) return { success: false, error: "Sheet 'Patients' not found" };
  const data = sheet.getDataRange().getValues();
  const headers = data[0];

  let rowIndex = -1;
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === patientData.id) { rowIndex = i + 1; break; }
  }

  const newRow = headers.map(h => {
    if (h.startsWith("medical_")) {
      const key = h.replace("medical_", "");
      if (patientData.medical && patientData.medical[key] !== undefined) {
        return Array.isArray(patientData.medical[key]) ? patientData.medical[key].join(",") : patientData.medical[key];
      }
      return "";
    }
    if (h.startsWith("em_")) {
      const key = h.replace("em_", "");
      return (patientData.emergencyContact && patientData.emergencyContact[key]) || "";
    }
    if (patientData[h] !== undefined) {
      return typeof patientData[h] === "boolean" ? String(patientData[h]) : patientData[h];
    }
    return "";
  });

  if (rowIndex > -1) {
    sheet.getRange(rowIndex, 1, 1, newRow.length).setValues([newRow]);
  } else {
    sheet.appendRow(newRow);
  }
  return { success: true };
}

/**
 * Save Alert (Upsert based on ID)
 */
function saveAlert(alertData) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ALERTS_SHEET_NAME);
  if (!sheet) return { success: false, error: "Sheet 'Alerts' not found" };

  // Headers for Alerts sheet:
  const defaultHeaders = ["id", "patientId", "patientName", "type", "category", "severity", "severityClass", "status", "statusClass", "timestamp", "description", "notes"];
  let headers = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
  
  if (!headers || headers.length === 0 || headers[0] === "") {
    sheet.getRange(1, 1, 1, defaultHeaders.length).setValues([defaultHeaders]);
    headers = defaultHeaders;
  }

  const data = sheet.getDataRange().getValues();
  const idIndex = 0; // Assume id is first column
  let rowIndex = -1;
  
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]) === String(alertData.id)) {
      rowIndex = i + 1; // 1-based index for spreadsheet
      break;
    }
  }

  const notesValue = typeof alertData.notes === 'string' ? alertData.notes : JSON.stringify(alertData.notes || []);
  const descValue = alertData.description || alertData.location || "";

  const rowData = headers.map(h => {
    if (h === "notes" || h === "note") return notesValue;
    if (h === "description" || h === "location") return descValue;
    if (alertData[h] !== undefined) {
      return typeof alertData[h] === "boolean" ? String(alertData[h]) : alertData[h];
    }
    return "";
  });

  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  return { success: true };
}

function deletePatient(patientId) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PATIENTS_SHEET_NAME);
  if (!sheet) return;
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === patientId) {
      sheet.deleteRow(i + 1); // +1 because sheet rows are 1-indexed
      break;
    }
  }
}

// ── DEVICES MANAGEMENT (ไม้เท้าที่ลงทะเบียนไว้ล่วงหน้า) ──
function saveDevice(deviceData) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(DEVICES_SHEET_NAME);
  if (!sheet) return { success: false, error: "ไม่พบ Sheet 'Devices'" };

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idIndex = 0; // คอลัมน์ id เป็นคอลัมน์แรกเสมอ

  let rowIndex = -1;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]) === String(deviceData.id)) {
      rowIndex = i + 1;
      break;
    }
  }

  const rowData = headers.map(h => {
    if (h === "registeredAt" && !deviceData[h]) {
      return rowIndex > -1 ? data[rowIndex - 1][headers.indexOf("registeredAt")] : new Date().toISOString();
    }
    if (deviceData[h] !== undefined) {
      return deviceData[h];
    }
    return "";
  });

  if (rowIndex > -1) {
    sheet.getRange(rowIndex, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  return { success: true };
}

function deleteDevice(deviceIdOrMac) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(DEVICES_SHEET_NAME);
  if (!sheet) return;
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(h => String(h).trim().toLowerCase());
  const macIdx = headers.indexOf("mac");
  const target = String(deviceIdOrMac).trim().toUpperCase();

  for (let i = 1; i < data.length; i++) {
    const rowId = String(data[i][0]).trim().toUpperCase();
    const rowMac = macIdx !== -1 ? String(data[i][macIdx]).trim().toUpperCase() : "";
    if (rowId === target || rowMac === target) {
      sheet.deleteRow(i + 1);
      break;
    }
  }
}

// ── ADMIN ACCOUNTS MANAGEMENT ──
function getAdminAccounts() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ADMIN_ACCOUNTS_SHEET_NAME)
             || SpreadsheetApp.getActiveSpreadsheet().getSheetByName("accounts");
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0].map(h => String(h).trim().toLowerCase());
  return data.slice(1).map(row => {
    let obj = {};
    headers.forEach((h, i) => {
      // ไม่ส่งรหัสผ่าน plain-text กลับไปเพื่อความปลอดภัย
      if (h !== "password") {
        obj[h] = row[i];
      }
    });
    obj.id = obj.email || String(row[0]);
    return obj;
  });
}

function saveAdminAccount(adminData) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ADMIN_ACCOUNTS_SHEET_NAME)
             || SpreadsheetApp.getActiveSpreadsheet().getSheetByName("accounts");
  if (!sheet) return { success: false, error: "ไม่พบ Sheet บัญชีผู้ใช้" };

  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(h => String(h).trim().toLowerCase());
  const emailIdx = headers.indexOf("email");
  if (emailIdx === -1) return { success: false, error: "ไม่พบคอลัมน์ email" };

  const targetEmail = String(adminData.email || "").trim().toLowerCase();
  let rowIndex = -1;

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][emailIdx]).trim().toLowerCase() === targetEmail) {
      rowIndex = i + 1;
      break;
    }
  }

  // หากเป็นการแก้ไขและไม่ได้กรอกรหัสผ่านใหม่ ให้ใช้รหัสผ่านเดิม
  let existingPass = "";
  if (rowIndex > 0) {
    const passIdx = headers.indexOf("password");
    if (passIdx !== -1) {
      existingPass = data[rowIndex - 1][passIdx];
    }
  }

  const rowData = headers.map(h => {
    if (h === "password") {
      return adminData.password ? String(adminData.password).trim() : existingPass;
    }
    if (adminData[h] !== undefined) {
      return adminData[h];
    }
    return "";
  });

  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  return { success: true };
}

function deleteAdminAccount(adminIdOrEmail) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ADMIN_ACCOUNTS_SHEET_NAME)
             || SpreadsheetApp.getActiveSpreadsheet().getSheetByName("accounts");
  if (!sheet) return;
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(h => String(h).trim().toLowerCase());
  const emailIdx = headers.indexOf("email");
  const target = String(adminIdOrEmail).trim().toLowerCase();

  for (let i = 1; i < data.length; i++) {
    const rowEmail = emailIdx !== -1 ? String(data[i][emailIdx]).trim().toLowerCase() : "";
    if (rowEmail === target || String(data[i][0]).trim().toLowerCase() === target) {
      sheet.deleteRow(i + 1);
      break;
    }
  }
}

/**
 * ลบแถวใน Logs ที่เก่ากว่า LOG_RETENTION_DAYS วัน
 * ตั้ง Time-trigger ให้รันฟังก์ชันนี้อัตโนมัติทุกวัน:
 *   Apps Script → Triggers → + Add Trigger
 *   → cleanupOldLogs → Time-driven → Day timer → Midnight to 1am
 */
function cleanupOldLogs() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LOGS_SHEET_NAME);
  if (!sheet) return;

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - LOG_RETENTION_DAYS);

  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return;

  // ลบจากล่างขึ้นบนเพื่อไม่ให้ index เลื่อน
  for (let i = data.length - 1; i >= 1; i--) {
    const rowDate = new Date(data[i][0]); // column A = timestamp
    if (rowDate < cutoff) {
      sheet.deleteRow(i + 1);
    }
  }
}
```

## ตั้ง Time-trigger สำหรับ cleanupOldLogs (แนะนำ)

1. เปิด Apps Script Editor
2. คลิก **Triggers** (ไอคอนนาฬิกา ด้านซ้าย)
3. **+ Add Trigger**
4. ตั้งค่าดังนี้:
   - Function: `cleanupOldLogs`
   - Event source: `Time-driven`
   - Type: `Day timer`
   - Time: `Midnight to 1am`
5. Save




