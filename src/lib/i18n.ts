export type LanguageCode = 'en' | 'hi';

export const DICTIONARY: Record<LanguageCode, Record<string, string>> = {
  en: {
    'nav.dashboard': 'Dashboard',
    'nav.customers': 'Customers',
    'nav.appointments': 'Appointments',
    'nav.services': 'Services',
    'nav.products': 'Products',
    'nav.billing': 'Billing & Invoices',
    'nav.expenses': 'Expenses',
    'nav.reports': 'Reports',
    'nav.staff': 'Staff',
    'nav.settings': 'Business Settings',
    'nav.profile': 'My Profile',
    'nav.logout': 'Sign Out',
    'dashboard.title': 'Business Overview',
    'dashboard.subtitle': 'Live financial and booking metrics from your database (IST)',
    'kpi.totalRevenue': 'Total Collected Revenue',
    'kpi.todayRevenue': "Today's Revenue",
    'kpi.totalCustomers': 'Total Customers',
    'kpi.todayAppointments': "Today's Appointments",
    'kpi.pendingPayments': 'Pending Payments',
    'kpi.monthlyExpenses': 'Monthly Expenses',
    'kpi.netProfit': 'Net Profit Estimate',
  },
  hi: {
    'nav.dashboard': 'डैशबोर्ड',
    'nav.customers': 'ग्राहक',
    'nav.appointments': 'अपॉइंटमेंट',
    'nav.services': 'सेवाएं',
    'nav.products': 'उत्पाद',
    'nav.billing': 'बिलिंग और चालान',
    'nav.expenses': 'खर्च प्रबंधन',
    'nav.reports': 'रिपोर्ट और विश्लेषण',
    'nav.staff': 'स्टाफ प्रबंधन',
    'nav.settings': 'व्यापार सेटिंग्स',
    'nav.profile': 'मेरी प्रोफ़ाइल',
    'nav.logout': 'साइन आउट',
    'dashboard.title': 'व्यापार अवलोकन',
    'dashboard.subtitle': 'आपके डेटाबेस से लाइव वित्तीय और बुकिंग आंकड़े (IST)',
    'kpi.totalRevenue': 'कुल एकत्रित राजस्व',
    'kpi.todayRevenue': 'आज का राजस्व',
    'kpi.totalCustomers': 'कुल ग्राहक',
    'kpi.todayAppointments': 'आज के अपॉइंटमेंट',
    'kpi.pendingPayments': 'बकाया भुगतान',
    'kpi.monthlyExpenses': 'मासिक खर्च',
    'kpi.netProfit': 'अनुमानित शुद्ध लाभ',
  },
};

export function t(lang: LanguageCode, key: string): string {
  return DICTIONARY[lang]?.[key] ?? DICTIONARY.en[key] ?? key;
}
