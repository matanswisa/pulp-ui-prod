import { msg, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import {
  Button,
  Modal,
  Progress,
  ProgressMeasureLocation,
} from '@patternfly/react-core';
import { useState } from 'react';
import {
  DebianDistributionAPI,
  DebianPublicationAPI,
  DebianRepositoryAPI,
} from 'src/api';
import { Alert, ClipboardCopy, Spinner } from 'src/components';
import {
  getRepoURL,
  parsePulpIDFromURL,
  waitForTaskUrl,
} from 'src/utilities';
import { Action } from './action';

type PublishStep =
  | 'idle'
  | 'syncing'
  | 'publishing'
  | 'distributing'
  | 'done'
  | 'error';

interface PublishState {
  step: PublishStep;
  progress: number;
  error?: string;
  aptLine?: string;
  distribution?: string;
  component?: string;
}

const PublishModal = ({
  closeAction,
  item,
  addAlert,
  query,
}: {
  closeAction: () => void;
  item: {
    name: string;
    pulp_href: string;
    latest_version_href?: string;
    signing_service?: string | null;
    remote?: {
      pulp_href?: string;
      distributions?: string;
      components?: string;
    };
  };
  addAlert: (alert) => void;
  query: () => void;
}) => {
  const [state, setState] = useState<PublishState>({
    step: 'idle',
    progress: 0,
  });

  const updateState = (updates: Partial<PublishState>) => {
    setState((prev) => ({ ...prev, ...updates }));
  };

  const needsSync =
    !item.latest_version_href ||
    item.latest_version_href.endsWith('/versions/0/');
  const hasRemote = !!item.remote;

  const runPublish = async () => {
    const pulpId = parsePulpIDFromURL(item.pulp_href);

    try {
      // Step 1: Sync if needed
      if (needsSync) {
        if (!hasRemote) {
          updateState({
            step: 'error',
            error: t`Repository has no remote. Cannot sync.`,
          });
          return;
        }

        updateState({ step: 'syncing', progress: 10 });
        const syncResponse = await DebianRepositoryAPI.sync(pulpId, {
          mirror: true,
          optimize: true,
        });
        await waitForTaskUrl(syncResponse.data.task, {
          waitMs: 1000,
          multiplier: 1.2,
          bailAfter: 60,
        });
        updateState({ progress: 30 });
      }

      // Step 2: Create Publication
      updateState({ step: 'publishing', progress: 40 });
      const pubResponse = await DebianPublicationAPI.create({
        repository: item.pulp_href,
      });
      await waitForTaskUrl(pubResponse.data.task, {
        waitMs: 1000,
        multiplier: 1.2,
        bailAfter: 30,
      });
      updateState({ progress: 60 });

      // Get the created publication
      const pubList = await DebianPublicationAPI.list({
        repository: item.pulp_href,
        ordering: '-pulp_created',
        limit: 1,
      });
      const publication = pubList.data.results[0];
      if (!publication) {
        throw new Error(t`Publication was not created`);
      }

      // Step 3: Create or Update Distribution
      updateState({ step: 'distributing', progress: 70 });

      // Check if distribution already exists for this repo
      const distList = (await DebianDistributionAPI.list({
        name: item.name,
        limit: 1,
      })) as {
        data: {
          results: {
            pulp_href: string;
            base_path: string;
            repository?: string;
            publication?: string;
          }[];
        };
      };

      let basePath = item.name;

      if (distList.data.results.length > 0) {
        const existingDist = distList.data.results[0];
        const distId = parsePulpIDFromURL(existingDist.pulp_href);
        basePath = existingDist.base_path;

        // If distribution was created with 'repository' instead of 'publication',
        // we need to delete and recreate it (Pulp doesn't allow both)
        if (existingDist.repository) {
          const deleteResponse = await DebianDistributionAPI.delete(distId);
          if (deleteResponse.data.task) {
            await waitForTaskUrl(deleteResponse.data.task, {
              waitMs: 500,
              multiplier: 1.2,
              bailAfter: 20,
            });
          }
          // Create new distribution with publication
          const distResponse = await DebianDistributionAPI.create({
            name: item.name,
            base_path: basePath,
            publication: publication.pulp_href,
          });
          if (distResponse.data.task) {
            await waitForTaskUrl(distResponse.data.task, {
              waitMs: 500,
              multiplier: 1.2,
              bailAfter: 20,
            });
          }
        } else {
          // Update existing distribution with new publication
          const updateResponse = await DebianDistributionAPI.update(distId, {
            publication: publication.pulp_href,
          });
          if (updateResponse.data.task) {
            await waitForTaskUrl(updateResponse.data.task, {
              waitMs: 500,
              multiplier: 1.2,
              bailAfter: 20,
            });
          }
        }
      } else {
        // Create new distribution
        const distResponse = await DebianDistributionAPI.create({
          name: item.name,
          base_path: basePath,
          publication: publication.pulp_href,
        });
        if (distResponse.data.task) {
          await waitForTaskUrl(distResponse.data.task, {
            waitMs: 500,
            multiplier: 1.2,
            bailAfter: 20,
          });
        }
      }
      updateState({ progress: 90 });

      // Build APT source line
      const distribution = item.remote?.distributions || '<distribution>';
      const component = item.remote?.components || '<component>';
      const repoUrl = getRepoURL(basePath);
      const aptLine = item.signing_service
        ? `deb [signed-by=/etc/apt/keyrings/pulp-repo-signing.gpg] ${repoUrl} ${distribution} ${component}`
        : `deb [trusted=yes] ${repoUrl} ${distribution} ${component}`;

      updateState({
        step: 'done',
        progress: 100,
        aptLine,
        distribution,
        component,
      });

      addAlert({
        variant: 'success',
        title: t`Repository "${item.name}" published successfully`,
      });

      query();
    } catch (err) {
      const errorMessage = err?.message || err?.toString() || t`Unknown error`;
      updateState({ step: 'error', error: errorMessage });
      addAlert({
        variant: 'danger',
        title: t`Failed to publish repository "${item.name}"`,
        description: errorMessage,
      });
    }
  };

  const getStepLabel = () => {
    switch (state.step) {
      case 'syncing':
        return t`Syncing repository...`;
      case 'publishing':
        return t`Creating publication...`;
      case 'distributing':
        return t`Creating distribution...`;
      case 'done':
        return t`Published successfully!`;
      case 'error':
        return t`Error`;
      default:
        return t`Ready to publish`;
    }
  };

  const isRunning = ['syncing', 'publishing', 'distributing'].includes(
    state.step,
  );

  return (
    <Modal
      actions={
        state.step === 'done'
          ? [
              <Button key='close' onClick={closeAction} variant='primary'>
                {t`Close`}
              </Button>,
            ]
          : state.step === 'error'
            ? [
                <Button key='retry' onClick={runPublish} variant='primary'>
                  {t`Retry`}
                </Button>,
                <Button key='close' onClick={closeAction} variant='link'>
                  {t`Close`}
                </Button>,
              ]
            : [
                <Button
                  key='publish'
                  onClick={runPublish}
                  variant='primary'
                  isDisabled={isRunning}
                >
                  {isRunning ? (
                    <>
                      {t`Publishing...`} <Spinner size='sm' />
                    </>
                  ) : (
                    t`Publish`
                  )}
                </Button>,
                <Button
                  key='close'
                  onClick={closeAction}
                  variant='link'
                  isDisabled={isRunning}
                >
                  {t`Cancel`}
                </Button>,
              ]
      }
      isOpen
      onClose={isRunning ? undefined : closeAction}
      title={t`Publish repository "${item.name}"`}
      variant='medium'
    >
      {state.step === 'idle' && (
        <>
          <p style={{ marginBottom: '1rem' }}>
            <Trans>
              This will create a publication and distribution for your
              repository, making it available as an APT source.
            </Trans>
          </p>
          {needsSync && hasRemote && (
            <Alert
              variant='info'
              isInline
              title={t`Sync required`}
              style={{ marginBottom: '1rem' }}
            >
              <Trans>
                Repository has not been synced yet. It will be synced first.
              </Trans>
            </Alert>
          )}
          {needsSync && !hasRemote && (
            <Alert
              variant='warning'
              isInline
              title={t`No remote`}
              style={{ marginBottom: '1rem' }}
            >
              <Trans>
                Repository has no remote attached. Please add a remote and sync
                first.
              </Trans>
            </Alert>
          )}
        </>
      )}

      {isRunning && (
        <Progress
          value={state.progress}
          title={getStepLabel()}
          measureLocation={ProgressMeasureLocation.top}
          style={{ marginBottom: '1rem' }}
        />
      )}

      {state.step === 'error' && (
        <Alert
          variant='danger'
          isInline
          title={t`Error`}
          style={{ marginBottom: '1rem' }}
        >
          {state.error}
        </Alert>
      )}

      {state.step === 'done' && state.aptLine && (
        <>
          <Alert
            variant='success'
            isInline
            title={t`Published successfully!`}
            style={{ marginBottom: '1rem' }}
          >
            <Trans>Your repository is now available as an APT source.</Trans>
          </Alert>
          <p style={{ marginBottom: '0.5rem' }}>
            <strong>{t`Add to /etc/apt/sources.list.d/pulp.list:`}</strong>
          </p>
          <ClipboardCopy isCode isReadOnly style={{ marginBottom: '1rem' }}>
            {state.aptLine}
          </ClipboardCopy>
          <p style={{ marginBottom: '0.5rem' }}>
            <strong>{t`Then run:`}</strong>
          </p>
          <ClipboardCopy isCode isReadOnly>
            sudo apt update
          </ClipboardCopy>
        </>
      )}
    </Modal>
  );
};

export const debianRepositoryPublishAction = Action({
  title: msg`Publish`,
  modal: ({ addAlert, query, setState, state }) =>
    state.publishModalOpen ? (
      <PublishModal
        item={state.publishModalOpen}
        closeAction={() => setState({ publishModalOpen: null })}
        addAlert={addAlert}
        query={query}
      />
    ) : null,
  onClick: (item, { setState }) => setState({ publishModalOpen: item }),
  visible: (_item, { hasPermission }) => hasPermission('deb.change_repository'),
  disabled: (item) => {
    if (
      item.last_sync_task &&
      ['running', 'waiting'].includes(item.last_sync_task.state)
    ) {
      return t`Sync task is already running.`;
    }
    return null;
  },
});
