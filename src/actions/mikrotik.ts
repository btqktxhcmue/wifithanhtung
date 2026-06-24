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
    // 1. Get Identity (Name)
    const idResponse = await fetch(`${protocol}://${host}:${port}/rest/system/identity`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const identity = idResponse.ok ? await idResponse.json() : { name: 'MikroTik' };

    // 2. Get Resource (CPU, RAM)
    const resResponse = await fetch(`${protocol}://${host}:${port}/rest/system/resource`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const resources = resResponse.ok ? await resResponse.json() : [{}];

    // 3. Get Interfaces (Traffic)
    const intResponse = await fetch(`${protocol}://${host}:${port}/rest/interface`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const interfaces = intResponse.ok ? await intResponse.json() : [];

    // 4. Get Profiles (for Script Checking)
    const profResponse = await fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/user/profile`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    const profiles = profResponse.ok ? await profResponse.json() : [];

    return {
      success: true,
      identity: identity,
      resource: resources[0] || resources || {},
      interfaces: interfaces,
      profiles: profiles
    };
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

export async function applyMikroTikOnLoginScript(config: any, scriptContent: string) {
  const { host, port, username, password } = config;
  const protocol = port === '443' ? 'https' : 'http';
  const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');

  try {
    const profResponse = await fetch(`${protocol}://${host}:${port}/rest/ip/hotspot/user/profile`, {
      headers: { 'Authorization': authHeader },
      cache: 'no-store',
    });
    if (!profResponse.ok) return { success: false, message: "Không thể lấy danh sách profile" };
    const profiles = await profResponse.json();

    const results = await Promise.all(profiles.map(async (p: any) => {
      const updateUrl = `${protocol}://${host}:${port}/rest/ip/hotspot/user/profile/${p['.id']}`;
      return fetch(updateUrl, {
        method: 'PATCH',
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 'on-login': scriptContent }),
      });
    }));

    const allOk = results.every(r => r.ok);
    return { success: allOk };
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