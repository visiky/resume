import React from 'react';
import { Helmet } from 'react-helmet';
import { IntlProvider } from 'react-intl';
import Header from '@/layout/header';
import Footer from '@/layout/footer';
import Content from '@/components';
import EN_US_LOCALE from '@/i18n/locales/en-US.json';
import { getLanguage, registerLocale, getLocale } from '@/i18n';
import { getSearchObj } from '@/helpers/location';
import './index.less';

registerLocale('en-US', EN_US_LOCALE);

const Page = () => {
  const lang = getLanguage();
  const currentUser = getSearchObj().user;
  const title = currentUser ? `${currentUser}'s resume` : 'Resume Generator';

  return (
    <IntlProvider locale={lang} messages={getLocale(lang)}>
      <Helmet>
        <title>{title}</title>
      </Helmet>
      <Header />
      <Content />
      <Footer />
    </IntlProvider>
  );
};

export default Page;
