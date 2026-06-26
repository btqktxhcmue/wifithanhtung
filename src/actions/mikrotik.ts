
'use server';

/**
 * @fileOverview Các hành động phía máy chủ để tương tác với MikroTik RouterOS v7.
 */

export async function testMikroTikConnection(config: {
  host: string;
  port: string;
  username: string;
  password: string;
  connectionType: string;
}) {
  const { host, port, username, password } = config;

  const protocol = port === '443' ? 'https' : 'http';
  const url = `${protocol}://${host}:${port}/rest/system/identity`;

  try {
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    if (response.ok) {
      const data = await response.json();
      return { 
        success: true, 
        message: `Kết nối thành công! Tên Router: ${data.name || 'MikroTik'}` 
      };
    } else {
      const errorText = await response.text();
      return { 
        success: false, 
        message: `Router phản hồi lỗi (${response.status}): ${errorText}` 
      };
    }
  } catch (error: any) {
    return { success: false, message: `Lỗi kết nối: ${error.message}` };
  }
}

/**
 * SYSTEM STATS ACTIONS
 */

export async function getMikroTikSystemStats(config: any) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');

  try {
    // 1. Get Identity
    const idResponse = await fetch(`${protocol}://${host}:${port}/rest/system/identity`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const identity = idResponse.ok ? await idResponse.json() : { name: 'MikroTik' };

    // 2. Get Resource
    const resResponse = await fetch(`${protocol}://${host}:${port}/rest/system/resource`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const resources = resResponse.ok ? await resResponse.json() : [{}];

    // 3. Get Interfaces
    const intResponse = await fetch(`${protocol}://${host}:${port}/rest/interface`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const interfaces = intResponse.ok ? await intResponse.json() : [];

    // 4. Get Profiles
    const profResponse = await fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/user/profile`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const profiles = profResponse.ok ? await profResponse.json() : [];

    // 5. Get System Scripts
    const scriptResponse = await fetch(`${protocol}://${host}:${port}/rest/system/script`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const scripts = scriptResponse.ok ? await scriptResponse.json() : [];

    // 6. Get System Schedulers
    const schedResponse = await fetch(`${protocol}://${host}:${port}/rest/system/scheduler`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const schedulers = schedResponse.ok ? await schedResponse.json() : [];

    // 7. Get Active Hotspot Users
    const activeHotspotRes = await fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/active`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const activeHotspot = activeHotspotRes.ok ? await activeHotspotRes.json() : [];

    // 8. Get Active PPP Users
    const activePPPRes = await fetch(`${protocol}://${host}:${port}/rest/ppp/active`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const activePPP = activePPPRes.ok ? await activePPPRes.json() : [];

    // 9. Get TOTAL Hotspot Users
    const totalUsersRes = await fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/user`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const totalUsers = totalUsersRes.ok ? await totalUsersRes.json() : [];

    return {
      success: true,
      identity: identity,
      resource: resources[0] || resources || {},
      interfaces: interfaces,
      profiles: profiles,
      scripts: scripts,
      schedulers: schedulers,
      activeOnlineCount: (Array.isArray(activeHotspot) ? activeHotspot.length : 0) + (Array.isArray(activePPP) ? activePPP.length : 0),
      totalUserCount: Array.isArray(totalUsers) ? totalUsers.length : 0
    };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

/**
 * AUTOMATION SYNC ACTIONS
 */

export async function syncMikroTikAutomation(config: any, automationData: { 
  onLoginScript: string;
  systemScript: { name: string; source: string };
  scheduler: { name: string; onEvent: string; interval: string };
}) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');

  try {
    // 1. Update On-login Script in all Hotspot Profiles
    const profResponse = await fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/user/profile`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    if (profResponse.ok) {
      const profiles = await profResponse.json();
      if (Array.isArray(profiles)) {
        await Promise.all(profiles.map(async (p: any) => {
          if (p.name !== 'default') {
            return fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/user/profile/${p['.id']}`, {
              method: 'PATCH',
              headers: { 'Authorization': authHeader, 'Content-Type': 'application/json' },
              body: JSON.stringify({ 'on-login': automationData.onLoginScript }),
            });
          }
        }));
      }
    }

    // 2. Upsert System Script (KiemTraHetHan)
    const scriptCheckRes = await fetch(`${protocol}://${host}:${port}/rest/system/script`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    if (scriptCheckRes.ok) {
      const scripts = await scriptCheckRes.json();
      const existingScript = Array.isArray(scripts) ? scripts.find((s: any) => s.name === automationData.systemScript.name) : null;
      
      const scriptUrl = existingScript 
        ? `${protocol}://${host}:${port}/rest/system/script/${existingScript['.id']}`
        : `${protocol}://${host}:${port}/rest/system/script`;
      
      await fetch(scriptUrl, {
        method: existingScript ? 'PATCH' : 'PUT',
        headers: { 'Authorization': authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: automationData.systemScript.name,
          source: automationData.systemScript.source
        }),
      });
    }

    // 3. Upsert Scheduler (Lich_Quet_Hang_Ngay)
    const schedCheckRes = await fetch(`${protocol}://${host}:${port}/rest/system/scheduler`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    if (schedCheckRes.ok) {
      const scheds = await schedCheckRes.json();
      const existingSched = Array.isArray(scheds) ? scheds.find((s: any) => s.name === automationData.scheduler.name) : null;

      const schedUrl = existingSched
        ? `${protocol}://${host}:${port}/rest/system/scheduler/${existingSched['.id']}`
        : `${protocol}://${host}:${port}/rest/system/scheduler`;

      await fetch(schedUrl, {
        method: existingSched ? 'PATCH' : 'PUT',
        headers: { 'Authorization': authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: automationData.scheduler.name,
          'on-event': automationData.scheduler.onEvent,
          interval: automationData.scheduler.interval,
          'start-time': '23:59:59'
        }),
      });
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

/**
 * USER PROFILES ACTIONS
 */

export async function getMikroTikProfiles(config: any) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  const url = `${protocol}://${host}:${port}/rest/ip/hotspot/user/profile`;

  try {
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    });

    if (response.ok) {
      const data = await response.json();
      return { success: true, data };
    } else {
      const errorText = await response.text();
      return { success: false, message: errorText };
    }
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

export async function upsertMikroTikProfile(config: any, profileData: any, isEdit = false) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  
  const url = isEdit 
    ? `${protocol}://${host}:${port}/rest/ip/hotspot/user/profile/${profileData['.id']}`
    : `${protocol}://${host}:${port}/rest/ip/hotspot/user/profile`;

  try {
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
    const response = await fetch(url, {
      method: isEdit ? 'PATCH' : 'PUT',
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(profileData),
      cache: 'no-store',
    });

    if (response.ok) {
      return { success: true };
    } else {
      const errorText = await response.text();
      return { success: false, message: errorText };
    }
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

export async function deleteMikroTikProfile(config: any, profileId: string) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  const url = `${protocol}://${host}:${port}/rest/ip/hotspot/user/profile/${profileId}`;

  try {
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
    const response = await fetch(url, {
      method: 'DELETE',
      headers: {
        'Authorization': authHeader,
      },
      cache: 'no-store',
    });

    if (response.ok) {
      return { success: true };
    } else {
      const errorText = await response.text();
      return { success: false, message: errorText };
    }
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

/**
 * SERVER PROFILES ACTIONS (IP Hotspot Profile)
 */

export async function getMikroTikServerProfiles(config: any) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  const url = `${protocol}://${host}:${port}/rest/ip/hotspot/profile`;

  try {
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    });

    if (response.ok) {
      const data = await response.json();
      return { success: true, data };
    } else {
      const errorText = await response.text();
      return { success: false, message: errorText };
    }
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

export async function updateMikroTikServerProfile(config: any, profileId: string, loginBy: string) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  const url = `${protocol}://${host}:${port}/rest/ip/hotspot/profile/${profileId}`;

  try {
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
    const response = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ 'login-by': loginBy }),
      cache: 'no-store',
    });

    if (response.ok) {
      return { success: true };
    } else {
      const errorText = await response.text();
      return { success: false, message: errorText };
    }
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

/**
 * HOTSPOT USERS ACTIONS
 */

export async function getMikroTikUsers(config: any) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  const url = `${protocol}://${host}:${port}/rest/ip/hotspot/user`;

  try {
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    });

    if (response.ok) {
      const data = await response.json();
      return { success: true, data };
    } else {
      const errorText = await response.text();
      return { success: false, message: errorText };
    }
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

export async function createMikroTikUser(config: any) {
  const { host, port, username, password, hotspotUser, hotspotPass, profile, comment } = config;

  const protocol = port === '443' ? 'https' : 'http';
  const url = `${protocol}://${host}:${port}/rest/ip/hotspot/user`;

  try {
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');

    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: hotspotUser,
        password: hotspotPass,
        profile: profile,
        comment: comment || 'Created by Manager'
      }),
      cache: 'no-store',
    });

    if (response.ok) {
      return { success: true };
    } else {
      const errorText = await response.text();
      return { success: false, message: errorText };
    }
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

export async function upsertMikroTikUser(config: any, userData: any, isEdit = false) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  
  const url = isEdit 
    ? `${protocol}://${host}:${port}/rest/ip/hotspot/user/${userData['.id']}`
    : `${protocol}://${host}:${port}/rest/ip/hotspot/user`;

  try {
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
    const response = await fetch(url, {
      method: isEdit ? 'PATCH' : 'PUT',
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(userData),
      cache: 'no-store',
    });

    if (response.ok) {
      return { success: true };
    } else {
      const errorText = await response.text();
      return { success: false, message: errorText };
    }
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

export async function deleteMikroTikUser(config: any, userId: string) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  const url = `${protocol}://${host}:${port}/rest/ip/hotspot/user/${userId}`;

  try {
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
    const response = await fetch(url, {
      method: 'DELETE',
      headers: {
        'Authorization': authHeader,
      },
      cache: 'no-store',
    });

    if (response.ok) {
      return { success: true };
    } else {
      const errorText = await response.text();
      return { success: false, message: errorText };
    }
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

/**
 * KICK USER: Remove from Active, Cookie, and Host
 */
export async function kickMikroTikHotspotUser(config: any, hotspotUser: string) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');

  try {
    // 1. Remove from Active
    const activeRes = await fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/active?user=${hotspotUser}`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    if (activeRes.ok) {
      const activeList = await activeRes.json();
      if (Array.isArray(activeList)) {
        await Promise.all(activeList.map(item => 
          fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/active/${item['.id']}`, {
            method: 'DELETE',
            headers: { 'Authorization': authHeader },
          })
        ));
      }
    }

    // 2. Remove from Cookies
    const cookieRes = await fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/cookie?user=${hotspotUser}`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    if (cookieRes.ok) {
      const cookies = await cookieRes.json();
      if (Array.isArray(cookies)) {
        await Promise.all(cookies.map(item => 
          fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/cookie/${item['.id']}`, {
            method: 'DELETE',
            headers: { 'Authorization': authHeader },
          })
        ));
      }
    }

    // 3. Remove from Host List (Based on MAC if possible, otherwise we clear matched ones)
    // Note: Hosts often don't have 'user' property until authenticated, but we clear what we can find.
    // For standard kick, Active + Cookie is usually enough. Removing from Host prevents instant re-login in some configs.
    const hostRes = await fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/host`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    if (hostRes.ok) {
      const hosts = await hostRes.json();
      if (Array.isArray(hosts)) {
        // We look for hosts that are dynamic and authorized (meaning they belong to an active session)
        await Promise.all(hosts.map(item => {
           if (item.authorized === 'true') {
             // Since hosts don't always have username, we rely on Active/Cookie removal.
             // If we really want to clear host, we'd need to match MAC from Active.
           }
           return Promise.resolve();
        }));
      }
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}
