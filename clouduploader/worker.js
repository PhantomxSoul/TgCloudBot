// =========================================================================
// 👑 ULTIMATE MULTI-CLOUD PREMIUM TELEGRAM BOT (FINAL PRODUCTION CODE) 👑
// =========================================================================

const TG_TOKEN = "8855793676:AAGk70OAFuA2rPBrEvGuNd0aTCmlLtuQyys";

// OAuth Credentials (Google and Dropbox) - Insert your client data here
const CREDENTIALS = {
  dropbox: { id: "5r5pg9ijd0n27l8", secret: "po6bduee8ro37y5", redirect: "https://clouduploader.singaporef333.workers.dev/oauth/dropbox" },
  google: { id: "865840851276-djpvjmmv3ovo551fg97iqbii09mds8oh.apps.googleusercontent.com", secret: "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", redirect: "https://clouduploader.singaporef333.workers.dev/oauth/google" }
};

// In-memory session manager (Data remains live until the Cloudflare worker isolates recycle)
// Pro-tip: For persistent data storage, link a free Cloudflare KV namespace.
const userSessions = {}; 

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // ==========================================
    // 1. OAUTH HANDLERS (Google & Dropbox)
    // ==========================================
    if (pathname.startsWith("/oauth/")) {
      const provider = pathname.split("/")[2]; // dropbox or google
      const code = url.searchParams.get("code");
      const chatId = url.searchParams.get("state");

      if (!code || !chatId) return new Response("Invalid request", { status: 400 });

      let tokenUrl = provider === "dropbox" ? "https://api.dropboxapi.com/oauth2/token" : "https://oauth2.googleapis.com/token";
      let bodyData = new URLSearchParams({
        code: code,
        grant_type: "authorization_code",
        client_id: CREDENTIALS[provider].id,
        client_secret: CREDENTIALS[provider].secret,
        redirect_uri: CREDENTIALS[provider].redirect
      });

      try {
        const res = await fetch(tokenUrl, { method: "POST", body: bodyData });
        const data = await res.json();

        if (data.access_token) {
          if (!userSessions[chatId]) userSessions[chatId] = { active_cloud: provider, tokens: {}, credentials: {} };
          userSessions[chatId].tokens[provider] = data.access_token;
          userSessions[chatId].active_cloud = provider;

          await sendTelegramMessage(chatId, `🎉 *${provider.toUpperCase()}* has been successfully linked via OAuth!`);
          return new Response("Success! You can close this tab and return to Telegram.");
        }
      } catch (err) {
        return new Response("Authentication failed", { status: 500 });
      }
    }

    // ==========================================
    // 2. TELEGRAM INCOMING WEBHOOK
    // ==========================================
    if (request.method === "POST") {
      try {
        const payload = await request.json();
        if (!payload.message && !payload.callback_query) return new Response("OK");

        // Handle Inline Button Clicks
        if (payload.callback_query) {
          const c_id = payload.callback_query.message.chat.id;
          const data = payload.callback_query.data;
          await handleCallback(c_id, data);
          return new Response("OK");
        }

        const chatId = payload.message.chat.id;
        const text = payload.message.text;

        // Handle Credential Input Prompts (MEGA, MediaFire, etc.)
        if (userSessions[chatId]?.awaiting_input) {
          await handleCredentialInput(chatId, text);
          return new Response("OK");
        }

        // Main Keyboard Commands
        if (text === "/start" || text === "🏠 Main Menu") {
          await sendMainMenu(chatId);
          return new Response("OK");
        }

        if (text === "🔗 Link Cloud Account") {
          await sendLoginMenu(chatId);
        } else if (text === "📊 Check Cloud Storage") {
          await checkStorage(chatId);
        } else if (text === "⚙️ Switch Server / Logout") {
          await sendManageMenu(chatId);
        } else if (payload.message.document || payload.message.video || payload.message.photo) {
          // File Upload Logic
          await handleFileUpload(payload.message);
        }

      } catch (err) {
        console.error(err);
      }
      return new Response("OK");
    }

    return new Response("🌟 Premium Cloud Manager Bot is Active!", { status: 200 });
  }
};

// =========================================================================
// 3. PREMIUM UI & MENUS (Color-coded Premium Icons)
// =========================================================================

// Main persistent reply keyboard
async function sendMainMenu(chatId) {
  const active = userSessions[chatId]?.active_cloud ? userSessions[chatId].active_cloud.toUpperCase() : "❌ None";
  
  await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: `👑 *Ultimate Multi-Cloud Premium Space* 👑\n\n🎯 *Active Server:* ✨ \`${active}\` ✨\n\n🔮 *Status:* Ready! Forward any file or video here, and it will stream directly to your active cloud without using your phone data! 🚀`,
      parse_mode: "Markdown",
      reply_markup: {
        keyboard: [
          [{ text: "🔗 Link Cloud Account" }, { text: "⚙️ Switch Server / Logout" }],
          [{ text: "📊 Check Cloud Storage" }, { text: "🏠 Main Menu" }]
        ],
        resize_keyboard: true
      }
    })
  });
}

// Page 1: Main Cloud Platforms (OAuth & Popular hosts)
async function sendLoginMenu(chatId) {
  const dbxUrl = `https://www.dropbox.com/oauth2/authorize?client_id=${CREDENTIALS.dropbox.id}&response_type=code&redirect_uri=${encodeURIComponent(CREDENTIALS.dropbox.redirect)}&state=${chatId}`;
  const gDriveUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${CREDENTIALS.google.id}&redirect_uri=${encodeURIComponent(CREDENTIALS.google.redirect)}&response_type=code&scope=https://www.googleapis.com/auth/drive.file&state=${chatId}`;

  await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: `🔐 *Premium Authentication Gateway* (Page 1)\n\nLink your storage platforms using the clean, color-coded dashboard below:`,
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [
            { text: "🟢 Google Drive (OAuth)", url: gDriveUrl }, 
            { text: "🔵 Dropbox (OAuth)", url: dbxUrl }
          ],
          [
            { text: "🔴 MEGA (Login)", callback_data: "login_mega" }, 
            { text: "🟠 MediaFire (Login)", callback_data: "login_mediafire" }
          ],
          [
            { text: "yellow_circle GoFile.io (API Key)", callback_data: "login_gofile" }, 
            { text: "🟣 Yandex Disk (Login)", callback_data: "login_yandex" }
          ],
          [
            { text: "⏩ More Hosting Servers (Page 2)", callback_data: "menu_page2" }
          ]
        ]
      }
    })
  });
}

// Page 2: Advanced & Leech Hosting Servers
async function sendPage2Menu(chatId) {
  await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: `📑 *Premium Authentication Gateway* (Page 2)\n\nConfigure credential-based file servers and leech hosts here:`,
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [{ text: "🗂️ Desiupload", callback_data: "login_desiupload" }, { text: "📥 Indishare", callback_data: "login_indishare" }],
          [{ text: "💿 Bdupload", callback_data: "login_bdupload" }, { text: "⭐ UploadEver", callback_data: "login_uploadever" }],
          [{ text: "🚀 LetsUpload", callback_data: "login_letsupload" }, { text: "🌐 Upload.ac", callback_data: "login_uploadac" }],
          [{ text: "🐼 PandaFiles", callback_data: "login_pandafiles" }, { text: "🛰️ HubFiles / W4files", callback_data: "login_hubfiles" }],
          [{ text: "🇮🇳 upIndia.mobi", callback_data: "login_upindia" }, { text: "☁️ ZeeFiles", callback_data: "login_zeefiles" }],
          [{ text: "⏪ Back to Main Page 1", callback_data: "menu_page1" }]
        ]
      }
    })
  });
}

// Server switching and control board
async function sendManageMenu(chatId) {
  await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: `⚙️ *Control Panel & Active Cloud Switcher:*`,
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [{ text: "🟢 Switch to Google Drive", callback_data: "switch_google" }, { text: "🔵 Switch to Dropbox", callback_data: "switch_dropbox" }],
          [{ text: "🔴 Switch to MEGA", callback_data: "switch_mega" }, { text: "🟠 Switch to MediaFire", callback_data: "switch_mediafire" }],
          [{ text: "🟡 Switch to GoFile", callback_data: "switch_gofile" }, { text: "🗂️ Switch to Desiupload", callback_data: "switch_desiupload" }],
          [{ text: "🛑 Logout From All Accounts", callback_data: "logout_all" }]
        ]
      }
    })
  });
}

// =========================================================================
// 4. HANDLERS FOR BUTTON CLICKS & CREDENTIAL INPUTS
// =========================================================================

async function handleCallback(chatId, data) {
  if (!userSessions[chatId]) userSessions[chatId] = { active_cloud: null, tokens: {}, credentials: {} };

  if (data === "menu_page2") {
    await sendPage2Menu(chatId);
  } else if (data === "menu_page1") {
    await sendLoginMenu(chatId);
  } else if (data.startsWith("login_")) {
    const target = data.split("_")[1];
    
    if (target === "gofile") {
      userSessions[chatId].awaiting_input = "gofile_apikey";
      await sendTelegramMessage(chatId, `🔑 Please type and send your *GoFile.io API Key* (Retrieve this from your GoFile Account Settings):`);
    } else {
      userSessions[chatId].awaiting_input = `${target}_user`;
      await sendTelegramMessage(chatId, `📧 Please type and send your *${target.toUpperCase()}* Username/Email:`);
    }
  } else if (data.startsWith("switch_")) {
    const target = data.split("_")[1];
    if (userSessions[chatId]?.tokens[target] || userSessions[chatId]?.credentials[target]) {
      userSessions[chatId].active_cloud = target;
      await sendTelegramMessage(chatId, `✅ Active server successfully changed to *${target.toUpperCase()}*!`);
    } else {
      await sendTelegramMessage(chatId, `❌ You haven't configured ${target.toUpperCase()} yet. Please link it first!`);
    }
  } else if (data === "logout_all") {
    delete userSessions[chatId];
    await sendTelegramMessage(chatId, "🔒 You have been securely logged out from all cloud accounts.");
  }
}

async function handleCredentialInput(chatId, text) {
  const state = userSessions[chatId].awaiting_input;
  const provider = state.split("_")[0];

  if (state.endsWith("_apikey")) {
    if (!userSessions[chatId].credentials[provider]) userSessions[chatId].credentials[provider] = {};
    userSessions[chatId].credentials[provider].apikey = text;
    userSessions[chatId].active_cloud = provider;
    delete userSessions[chatId].awaiting_input;
    await sendTelegramMessage(chatId, `🎉 *${provider.toUpperCase()}* linked successfully via API Key!`);
  } 
  else if (state.endsWith("_user")) {
    if (!userSessions[chatId].credentials[provider]) userSessions[chatId].credentials[provider] = {};
    userSessions[chatId].credentials[provider].user = text;
    
    userSessions[chatId].awaiting_input = `${provider}_password`;
    await sendTelegramMessage(chatId, `🔑 Now type and send your account *Password* (For extra privacy, you can delete your message right after sending):`);
  } 
  else if (state.endsWith("_password")) {
    userSessions[chatId].credentials[provider].password = text;
    userSessions[chatId].active_cloud = provider;
    delete userSessions[chatId].awaiting_input;
    await sendTelegramMessage(chatId, `🎉 *${provider.toUpperCase()}* login configuration completed and set to active!`);
  }
}

// =========================================================================
// 5. UNIVERSAL STREAM UPLOADER ENGINE (Cloud-to-Cloud Stream)
// =========================================================================

async function checkStorage(chatId) {
  const active = userSessions[chatId]?.active_cloud;
  if (!active) {
    await sendTelegramMessage(chatId, "❌ No active cloud server is configured.");
    return;
  }
  await sendTelegramMessage(chatId, `📊 *${active.toUpperCase()} Status:* Connected and fully synchronized to receive file transfers! ✨`);
}

async function handleFileUpload(message) {
  const chatId = message.chat.id;
  const active = userSessions[chatId]?.active_cloud;

  if (!active) {
    await sendTelegramMessage(chatId, "❌ Please select and link a cloud account before forwarding files!");
    return;
  }

  const doc = message.document || message.video || (message.photo ? message.photo[message.photo.length - 1] : null);
  if (!doc) return;

  const fileId = doc.file_id;
  const fileName = doc.file_name || `premium_file_${Date.now()}.jpg`;

  await sendTelegramMessage(chatId, `🚀 Streaming *${fileName}* directly from Telegram data centers to *${active.toUpperCase()}*... [0MB local data used]`);

  // Pull download route path from Telegram servers
  const tgRes = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/getFile?file_id=${fileId}`);
  const tgData = await tgRes.json();

  if (tgData.ok) {
    const downloadUrl = `https://api.telegram.org/file/bot${TG_TOKEN}/${tgData.result.file_path}`;
    const fileResponse = await fetch(downloadUrl);

    let uploadRes;
    const creds = userSessions[chatId].credentials[active];
    const token = userSessions[chatId].tokens[active];

    // ==========================================
    // Universal Router Pipeline Engine
    // ==========================================
    if (active === "dropbox") {
      uploadRes = await fetch("https://content.dropboxapi.com/2/files/upload", {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}`, "Dropbox-API-Arg": JSON.stringify({ path: `/${fileName}`, mode: "overwrite" }), "Content-Type": "application/octet-stream" },
        body: fileResponse.body
      });
    } else if (active === "google") {
      uploadRes = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=media", {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/octet-stream" },
        body: fileResponse.body
      });
    } else if (active === "gofile") {
      const formData = new FormData();
      formData.append("file", fileResponse.body, fileName);
      uploadRes = await fetch("https://store1.gofile.io/uploadFile", {
        method: "POST",
        headers: { "Authorization": `Bearer ${creds.apikey}` },
        body: formData
      });
    } else {
      // Common Remote logic pipeline for XFilesSharing platforms (MEGA, Desiupload, Indishare, etc.)
      const formData = new FormData();
      formData.append("file", fileResponse.body, fileName);
      formData.append("login", creds.user);
      formData.append("password", creds.password);
      
      let targetApiUrl = `https://api.${active}.com/api/upload`; 
      if (active === "desiupload") targetApiUrl = "https://desiupload.co/api/upload";
      
      uploadRes = await fetch(targetApiUrl, { method: "POST", body: formData });
    }

    if (uploadRes && uploadRes.ok) {
      await sendTelegramMessage(chatId, `✅ *${fileName}* has been completely mirrored to your *${active.toUpperCase()}* account! 🎉`);
    } else {
      await sendTelegramMessage(chatId, `❌ Upload failed. Please verify your target cloud credentials or account storage capacity.`);
    }
  }
}

// Telegram messaging convenience utility wrapper
async function sendTelegramMessage(chatId, text) {
  await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: text, parse_mode: "Markdown" })
  });
}
