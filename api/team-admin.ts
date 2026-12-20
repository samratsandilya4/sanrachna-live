import { createClient } from '@supabase/supabase-js';

type EditorialRole =
  | 'webmaster'
  | 'chief_editor'
  | 'editor'
  | 'reviewer'
  | 'photography'
  | 'design'
  | 'pr';

const allowedRoles = new Set<EditorialRole>([
  'webmaster',
  'chief_editor',
  'editor',
  'reviewer',
  'photography',
  'design',
  'pr',
]);

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const supabaseUrl = (
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
  ).trim().replace(/^['"]|['"]$/g, '');
  const serviceRoleKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  ).trim().replace(/^['"]|['"]$/g, '');
  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({
      error: '[configuration] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY on Vercel',
    });
  }
  if (!supabaseUrl.startsWith('https://')) {
    return res.status(500).json({
      error: '[configuration] SUPABASE_URL must start with https://',
    });
  }

  const authorization = req.headers?.authorization;
  if (
    typeof authorization !== 'string' ||
    !authorization.startsWith('Bearer ')
  ) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const token = authorization.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  try {
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: authData, error: authError } =
      await supabaseAdmin.auth.getUser(token);
    if (authError || !authData?.user?.email) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }

    const callerEmail = authData.user.email.trim().toLowerCase();
    const { data: callerRoles, error: callerRoleError } = await supabaseAdmin
      .from('editorial_roles')
      .select('role')
      .ilike('email', callerEmail)
      .limit(1);

    if (callerRoleError) {
      return res.status(500).json({ error: callerRoleError.message });
    }
    const callerRole =
      (callerRoles || []).find(
        (row: { role?: string }) =>
          typeof row.role === 'string' &&
          String(row.role).toLowerCase() === 'webmaster'
      );
    if (!callerRole) {
      return res.status(403).json({
        error: 'Web Master access is required.',
      });
    }

    let body: any = req.body || {};
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch (error: any) {
        return res.status(400).json({
          error:
            typeof error?.message === 'string'
              ? error.message
              : 'Invalid JSON request body.',
        });
      }
    }
    const action = body.action;

    if (action === 'list') {
      const [roleResult, authUsersResult] = await Promise.all([
        supabaseAdmin
          .from('editorial_roles')
          .select('email, full_name, role, created_at')
          .order('created_at', { ascending: true }),
        supabaseAdmin.auth.admin.listUsers({ perPage: 200 }),
      ]);

      if (roleResult.error) {
        return res.status(400).json({ error: roleResult.error.message });
      }
      if (authUsersResult.error) {
        return res.status(400).json({ error: authUsersResult.error.message });
      }

      const authByEmail = new Map(
        authUsersResult.data.users
          .filter((user) => user.email)
          .map((user) => [user.email!.trim().toLowerCase(), user])
      );

      const roleRows = (roleResult.data || []) as Array<{
        email: string;
        full_name: string;
        role: EditorialRole;
        created_at: string;
      }>;

      const merged = roleRows.map((row) => {
        const normalizedEmail = row.email.trim().toLowerCase();
        const authUser = authByEmail.get(normalizedEmail);
        authByEmail.delete(normalizedEmail);
        return {
          email: normalizedEmail,
          full_name: row.full_name,
          role: row.role,
          created_at: row.created_at,
          user_id: authUser?.id ?? null,
          last_sign_in_at: authUser?.last_sign_in_at ?? null,
          has_auth_account: Boolean(authUser),
        };
      });

      for (const [email, authUser] of authByEmail) {
        merged.push({
          email,
          full_name:
            typeof authUser.user_metadata?.full_name === 'string'
              ? authUser.user_metadata.full_name
              : '',
          role: 'reviewer',
          created_at: authUser.created_at,
          user_id: authUser.id,
          last_sign_in_at: authUser.last_sign_in_at ?? null,
          has_auth_account: true,
        });
      }

      return res.status(200).json({ members: merged });
    }

    if (action === 'create') {
      const email =
        typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const fullName =
        typeof body.full_name === 'string' ? body.full_name.trim() : '';
      const password =
        typeof body.password === 'string' ? body.password : '';
      const role = (
        typeof body.role === 'string' ? body.role.trim().toLowerCase() : ''
      ) as EditorialRole;

      if (!email || !fullName) {
        return res.status(400).json({ error: 'Name and email are required.' });
      }
      if (!allowedRoles.has(role)) {
        return res.status(400).json({ error: 'Invalid editorial role.' });
      }
      if (password.length < 8) {
        return res.status(400).json({
          error: 'Password must contain at least 8 characters.',
        });
      }

      const { data: created, error: createError } =
        await supabaseAdmin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName },
        });
      if (createError) {
        const status =
          /already|duplicate|exists/i.test(createError.message) ? 409 : 400;
        return res.status(status).json({ error: createError.message });
      }

      const { error: roleError } = await supabaseAdmin
        .from('editorial_roles')
        .upsert(
          { email, full_name: fullName, role },
          { onConflict: 'email' }
        );
      if (roleError) {
        if (created.user?.id) {
          await supabaseAdmin.auth.admin.deleteUser(created.user.id);
        }
        return res.status(400).json({ error: roleError.message });
      }

      return res.status(200).json({
        email,
        full_name: fullName,
        role,
        user_id: created.user?.id ?? null,
      });
    }

    if (action === 'update_role') {
      const email =
        typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const role = (
        typeof body.role === 'string' ? body.role.trim().toLowerCase() : ''
      ) as EditorialRole;
      if (!email) {
        return res.status(400).json({ error: 'Email is required.' });
      }
      if (email === callerEmail) {
        return res.status(400).json({
          error: 'You cannot downgrade or change your own role.',
        });
      }
      if (!allowedRoles.has(role)) {
        return res.status(400).json({ error: 'Invalid editorial role.' });
      }

      const { data: existing } = await supabaseAdmin
        .from('editorial_roles')
        .select('full_name')
        .ilike('email', email)
        .maybeSingle();

      const { error: roleError } = await supabaseAdmin
        .from('editorial_roles')
        .upsert(
          {
            email,
            full_name: existing?.full_name || '',
            role,
          },
          { onConflict: 'email' }
        );
      if (roleError) {
        return res.status(400).json({ error: roleError.message });
      }
      return res.status(200).json({ email, role });
    }

    if (action === 'reset_password') {
      const email =
        typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const userId =
        typeof body.user_id === 'string' ? body.user_id : '';
      const password =
        typeof body.new_password === 'string' ? body.new_password : '';
      if (password.length < 8) {
        return res.status(400).json({
          error: 'Password must contain at least 8 characters.',
        });
      }
      if (!email && !userId) {
        return res.status(400).json({ error: 'User is required.' });
      }

      let resolvedUserId = userId;
      if (!resolvedUserId) {
        const { data: users } =
          await supabaseAdmin.auth.admin.listUsers({ perPage: 200 });
        resolvedUserId =
          users?.users.find(
            (user) => user.email?.trim().toLowerCase() === email
          )?.id || '';
      }
      if (!resolvedUserId) {
        return res.status(404).json({ error: 'Auth account not found.' });
      }

      const { error: resetError } =
        await supabaseAdmin.auth.admin.updateUserById(resolvedUserId, {
          password,
        });
      if (resetError) {
        return res.status(400).json({ error: resetError.message });
      }
      return res.status(200).json({ email, password_reset: true });
    }

    if (action === 'delete') {
      const email =
        typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const userId =
        typeof body.user_id === 'string' ? body.user_id : '';
      if (!email) {
        return res.status(400).json({ error: 'Email is required.' });
      }
      if (email === callerEmail) {
        return res.status(400).json({
          error: 'You cannot delete your own account.',
        });
      }

      let resolvedUserId = userId;
      if (!resolvedUserId) {
        const { data: users } =
          await supabaseAdmin.auth.admin.listUsers({ perPage: 200 });
        resolvedUserId =
          users?.users.find(
            (user) => user.email?.trim().toLowerCase() === email
          )?.id || '';
      }

      if (resolvedUserId) {
        const { error: authDeleteError } =
          await supabaseAdmin.auth.admin.deleteUser(resolvedUserId);
        if (authDeleteError) {
          return res.status(400).json({ error: authDeleteError.message });
        }
      }

      const { error: roleDeleteError } = await supabaseAdmin
        .from('editorial_roles')
        .delete()
        .ilike('email', email);
      if (roleDeleteError) {
        return res.status(400).json({ error: roleDeleteError.message });
      }
      return res.status(200).json({ email, deleted: true });
    }

    return res.status(400).json({ error: 'Unknown team admin action.' });
  } catch (error: any) {
    const status =
      typeof error?.status === 'number'
        ? error.status
        : typeof error?.statusCode === 'number'
          ? error.statusCode
          : 500;
    return res.status(status).json({
      error:
        typeof error?.message === 'string'
          ? `[handler] ${error.message}`
          : '[handler] Team administration failed.',
    });
  }
}
