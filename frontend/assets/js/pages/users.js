Layout.init('users');
UI.crudPage({
  resource: 'users',
  title: 'User Accounts',
  singular: 'User',
  subtitle: 'People who can sign in. New Admin and Dev accounts wait here for approval',
  rowAction: { label: 'Approve', when: u => u.status === 'Pending', data: { status: 'Active' } },
  fields: [
    { key: 'full_name', label: 'Full Name', required: true },
    { key: 'email', label: 'Email', type: 'email', required: true },
    { key: 'role', label: 'Role', options: ['Sales', 'Manager', 'Admin', ...TEAM_ROLES, 'Developer', 'Customer'] },
    { key: 'client_id', label: 'Client (customers only)', ref: 'clients' },
    { key: 'status', label: 'Status', options: ['Active', 'Pending'], badge: true },
    // Sent to the backend, which stores only password_hash.
    { key: 'password', label: 'Password', type: 'password', table: false, requiredOnCreate: true, editHint: 'At least 8 characters. Leave empty to keep the current password', minlength: 8 },
  ],
});
