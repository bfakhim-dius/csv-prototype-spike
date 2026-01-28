// Copyright 2025 Amazon.com, Inc. or its affiliates. All
// Rights Reserved.
//
// Licensed under the Apache License, Version 2.0 (the
// "License"); you may not use this file except in compliance
// with the License. You may obtain a copy of the License at
//
//    http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on
// an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.
//
// SPDX-License-Identifier: Apache-2.0

import * as React from 'react';
import { createContext, useCallback, useEffect, useState } from 'react';
import { useAuth } from 'react-oidc-context';
import Config from '../../config';
import {
  genAIDisclaimerContent,
  getAIDisclaimerHeader,
  versionDisclaimerContent,
  versionDisclaimerHeader,
} from '../../constants/DisclaimerConstants';
import { NavItems } from './navitems';

import {
  Box,
  BreadcrumbGroup,
  type BreadcrumbGroupProps,
  HelpPanel,
  SideNavigation,
  SpaceBetween,
  TopNavigation,
} from '@cloudscape-design/components';
import CloudscapeAppLayout, { type AppLayoutProps } from '@cloudscape-design/components/app-layout';
import { matchByPath, useLocation, useNavigate } from '@tanstack/react-router';
import { Outlet } from '@tanstack/react-router';
import { useRuntimeConfig } from '../../hooks/useRuntimeConfig';

const getBreadcrumbs = (pathName: string, search: string, defaultBreadcrumb: string, availableRoutes?: string[]) => {
  const baseUrl = import.meta.env.BASE_URL.replaceAll('/', '');
  const segments = [defaultBreadcrumb, ...pathName.split('/').filter((segment) => !['', baseUrl].includes(segment))];

  return segments.map((segment, i) => {
    const href =
      i === 0
        ? '/'
        : `/${segments
            .slice(1, i + 1)
            .join('/')
            .replace('//', '/')}`;

    const matched = !availableRoutes || availableRoutes.find((r) => matchByPath(r, href, {}));

    return {
      href: matched ? `${href}${search}` : '#',
      text: segment,
    };
  });
};

export interface AppLayoutContext {
  appLayoutProps: AppLayoutProps;
  setAppLayoutProps: (props: AppLayoutProps) => void;
  displayHelpPanel: (helpContent: React.ReactNode) => void;
}

/**
 * Context for updating/retrieving the AppLayout.
 */
export const AppLayoutContext = createContext({
  appLayoutProps: {},
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  setAppLayoutProps: (_: AppLayoutProps) => {},
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  displayHelpPanel: (_: React.ReactNode) => {},
});

/**
 * Defines the App layout and contains logic for routing.
 */
const AppLayout: React.FC = () => {
  const { user, removeUser, signoutRedirect, clearStaleState } = useAuth();
  const navigate = useNavigate();
  const appLayout = React.useRef<AppLayoutProps.Ref>(null);
  const [activeBreadcrumbs, setActiveBreadcrumbs] = useState<BreadcrumbGroupProps.Item[]>([{ text: '/', href: '/' }]);
  const [appLayoutProps, setAppLayoutProps] = useState<AppLayoutProps>({});
  const [toolsOpen, setToolsOpen] = useState<boolean>(false);
  const { pathname, search } = useLocation();
  const { version } = useRuntimeConfig();

  const baseUrl = import.meta.env.BASE_URL;

  const setAppLayoutPropsSafe = useCallback(
    (props: AppLayoutProps) => {
      JSON.stringify(appLayoutProps) !== JSON.stringify(props) && setAppLayoutProps(props);
    },
    [appLayoutProps],
  );
  useEffect(() => {
    const breadcrumbs = getBreadcrumbs(
      pathname,
      // biome-ignore lint/style/useTemplate: <explanation>
      Object.entries(search).reduce((p, [k, v]) => p + `${k}=${v}`, ''),
      '/',
    );
    setActiveBreadcrumbs(breadcrumbs);
  }, [pathname, search]);

  const onNavigate = useCallback(
    (
      e: CustomEvent<{
        href: string;
        external?: boolean;
      }>,
    ) => {
      if (!e.detail.external) {
        e.preventDefault();
        setAppLayoutPropsSafe({
          contentType: undefined,
        });
        navigate({ to: e.detail.href });
      }
    },
    [navigate, setAppLayoutPropsSafe],
  );

  return (
    <AppLayoutContext.Provider
      value={{
        appLayoutProps,
        setAppLayoutProps: setAppLayoutPropsSafe,
        displayHelpPanel: (helpContent: React.ReactNode) => {
          setAppLayoutPropsSafe({ tools: helpContent, toolsHide: false });
          appLayout.current?.openTools();
        },
      }}
    >
      <TopNavigation
        identity={{
          href: '/',
          title: Config.applicationName,
          logo: {
            src: Config.logo,
          },
        }}
        utilities={[
          {
            type: 'menu-dropdown',
            text: `${user?.profile?.['cognito:username']}`,
            iconName: 'user-profile-active',
            onItemClick: (e) => {
              if (e.detail.id === 'signout') {
                removeUser();
                signoutRedirect({
                  post_logout_redirect_uri: `${window.location.origin}${baseUrl}`,
                  extraQueryParams: {
                    redirect_uri: `${window.location.origin}${baseUrl}`,
                    response_type: 'code',
                  },
                });
                clearStaleState();
              }
            },
            items: [{ id: 'signout', text: 'Sign out' }],
          },
        ]}
      />
      <CloudscapeAppLayout
        ref={appLayout}
        breadcrumbs={<BreadcrumbGroup onFollow={onNavigate} items={activeBreadcrumbs} />}
        toolsOpen={toolsOpen}
        onToolsChange={(e) => setToolsOpen(e.detail.open)}
        tools={
          <HelpPanel header="Disclaimers">
            <SpaceBetween size="s">
              <div>
                <h3>{versionDisclaimerHeader}</h3>
                <p>{versionDisclaimerContent}</p>
              </div>

              <Box padding={{ vertical: 'xs' }}>
                <hr style={{ border: 'none', borderTop: '1px solid #e9ebed', margin: 0 }} />
              </Box>

              <div style={{ marginBottom: '24px' }}>
                <h3>{getAIDisclaimerHeader}</h3>
                <p>{genAIDisclaimerContent}</p>
              </div>

              <Box padding={{ vertical: 'xs' }}>
                <hr style={{ border: 'none', borderTop: '1px solid #e9ebed', margin: 0 }} />
              </Box>

              <div style={{ marginBottom: '24px' }}>
                <h3>App Version</h3>
                <p>{`${Config.applicationName} ${version}`}</p>
              </div>
            </SpaceBetween>
          </HelpPanel>
        }
        navigation={
          <SideNavigation
            header={{ text: Config.applicationName, href: '/' }}
            activeHref={pathname}
            onFollow={onNavigate}
            items={NavItems}
          />
        }
        content={<Outlet />}
        {...appLayoutProps}
      />
    </AppLayoutContext.Provider>
  );
};

export default AppLayout;
