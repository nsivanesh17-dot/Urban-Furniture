import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  X, User, Mail, Shield, KeyRound, Sun, Moon,
  LogOut, CheckCircle2, UserCheck, ExternalLink, Save
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';

export default function ProfileModal({ isOpen, onClose }) {
  const { user, login, logout, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('overview');
  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    login_id: user?.login_id || '',
  });
  const [passData, setPassData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  if (!isOpen) return null;

  const handleUpdateProfile = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim()) {
      toast.error('Name and Email are required.');
      return;
    }
    const updatedUser = { ...user, name: formData.name, email: formData.email };
    const token = localStorage.getItem('uf-token') || 'mock-token';
    login(token, updatedUser);
    toast.success('Profile updated successfully!');
    setActiveTab('overview');
  };

  const handleUpdatePassword = (e) => {
    e.preventDefault();
    if (passData.newPassword.length < 6) {
      toast.error('New password must be at least 6 characters.');
      return;
    }
    if (passData.newPassword !== passData.confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    toast.success('Password changed successfully!');
    setPassData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setActiveTab('overview');
  };

  const handleLogout = () => {
    onClose();
    logout();
    navigate('/login');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
      <div
        className="w-full max-w-lg bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Banner */}
        <div className="relative bg-gradient-to-r from-primary-600 via-indigo-600 to-primary-700 px-6 pt-6 pb-12 text-white">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/20 hover:bg-white/30 transition-colors text-white"
            aria-label="Close"
          >
            <X size={18} />
          </button>
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/20">
              Account Profile
            </span>
          </div>
        </div>

        {/* Profile Card & Avatar */}
        <div className="px-6 pb-6 relative">
          <div className="flex items-end justify-between -mt-10 mb-4">
            <div className="flex items-end gap-3.5">
              <div className="w-20 h-20 rounded-2xl bg-white dark:bg-gray-800 p-1 shadow-lg border-2 border-white dark:border-gray-700 flex-shrink-0">
                <div className="w-full h-full rounded-xl bg-gradient-to-br from-primary-500 to-indigo-600 flex items-center justify-center text-white text-2xl font-bold">
                  {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
              </div>
              <div className="pb-1">
                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                  {user?.name || 'User'}
                  <UserCheck size={18} className="text-primary-500" />
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">{user?.email || 'user@example.com'}</p>
              </div>
            </div>

            <span className={`text-xs px-2.5 py-1 rounded-full font-semibold capitalize ${
              isAdmin
                ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300'
                : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
            }`}>
              {user?.role === 'admin' ? 'Administrator' : (user?.role || 'User')}
            </span>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-gray-200 dark:border-gray-800 mb-5">
            <button
              onClick={() => setActiveTab('overview')}
              className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === 'overview'
                  ? 'border-primary-600 text-primary-600 dark:border-primary-400 dark:text-primary-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('edit')}
              className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === 'edit'
                  ? 'border-primary-600 text-primary-600 dark:border-primary-400 dark:text-primary-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              Edit Details
            </button>
            <button
              onClick={() => setActiveTab('security')}
              className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === 'security'
                  ? 'border-primary-600 text-primary-600 dark:border-primary-400 dark:text-primary-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              Security
            </button>
          </div>

          {/* Tab 1: Overview */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800">
                  <span className="text-xs text-gray-400 block mb-1">Login Handle</span>
                  <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{user?.login_id || '—'}</p>
                </div>
                <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800">
                  <span className="text-xs text-gray-400 block mb-1">Assigned Role</span>
                  <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 capitalize">
                    {user?.role === 'admin' ? 'Administrator' : (user?.role || 'User')}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800 col-span-2">
                  <span className="text-xs text-gray-400 block mb-1">Email Address</span>
                  <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{user?.email || '—'}</p>
                </div>
              </div>

              {/* Preferences & Quick Actions */}
              <div className="pt-2 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={toggleTheme}
                    className="btn-secondary text-xs py-1.5 px-3"
                  >
                    {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                    <span>{theme === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
                  </button>

                  {(user?.role === 'contact' || user?.role === 'user') && (
                    <button
                      onClick={() => { onClose(); navigate('/portal'); }}
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      <ExternalLink size={14} />
                      <span>Customer Portal</span>
                    </button>
                  )}
                </div>

                <button
                  onClick={handleLogout}
                  className="btn-danger text-xs py-1.5 px-3"
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}

          {/* Tab 2: Edit Details */}
          {activeTab === 'edit' && (
            <form onSubmit={handleUpdateProfile} className="space-y-3.5">
              <div>
                <label className="label text-xs">Full Name</label>
                <input
                  type="text"
                  className="input text-sm py-2"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter full name"
                />
              </div>
              <div>
                <label className="label text-xs">Email Address</label>
                <input
                  type="email"
                  className="input text-sm py-2"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="Enter email address"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className="btn-secondary text-xs py-2 px-3.5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary text-xs py-2 px-3.5"
                >
                  <Save size={14} />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          )}

          {/* Tab 3: Security */}
          {activeTab === 'security' && (
            <form onSubmit={handleUpdatePassword} className="space-y-3.5">
              <div>
                <label className="label text-xs">Current Password</label>
                <input
                  type="password"
                  className="input text-sm py-2"
                  value={passData.currentPassword}
                  onChange={(e) => setPassData({ ...passData, currentPassword: e.target.value })}
                  placeholder="Enter current password"
                />
              </div>
              <div>
                <label className="label text-xs">New Password</label>
                <input
                  type="password"
                  className="input text-sm py-2"
                  value={passData.newPassword}
                  onChange={(e) => setPassData({ ...passData, newPassword: e.target.value })}
                  placeholder="Min 6 characters"
                />
              </div>
              <div>
                <label className="label text-xs">Confirm New Password</label>
                <input
                  type="password"
                  className="input text-sm py-2"
                  value={passData.confirmPassword}
                  onChange={(e) => setPassData({ ...passData, confirmPassword: e.target.value })}
                  placeholder="Re-enter new password"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className="btn-secondary text-xs py-2 px-3.5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary text-xs py-2 px-3.5"
                >
                  <KeyRound size={14} />
                  <span>Update Password</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
