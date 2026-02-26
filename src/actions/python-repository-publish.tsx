import { msg, t } from '@lingui/core/macro';
import {
  Button,
  Modal,
  Progress,
  ProgressMeasureLocation,
} from '@patternfly/react-core';
import { useState } from 'react';
import {
  PythonDistributionAPI,
  PythonPublicationAPI,
  PythonRepositoryAPI,
} from 'src/api';
import { Alert, ClipboardCopy, Spinner } from 'src/components';
import { getRepoURL, parsePulpIDFromURL, waitForTaskUrl } from 'src/utilities';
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
  pipIndexUrl?: string;
}

interface PublishModalProps {
  addAlert: (alert) => void;
  closeAction: () => void;
  item: {
    latest_version_href?: string;
    name: string;
    pulp_href: string;
    remote?: string;
  };
  query: () => void;
}

const PublishModal = ({
  closeAction,
  item,
  addAlert,
  query,
}: PublishModalProps) => {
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
      if (needsSync) {
        if (!hasRemote) {
          updateState({
            step: 'error',
            error: t`Repository has no remote. Cannot sync.`,
          });
          return;
        }

        updateState({ step: 'syncing', progress: 15 });
        const syncResponse = await PythonRepositoryAPI.sync(pulpId, {});
        await waitForTaskUrl(syncResponse.data.task, {
          waitMs: 1000,
          multiplier: 1.2,
          bailAfter: 60,
        });
        updateState({ progress: 35 });
      }

      updateState({ step: 'publishing', progress: 50 });
      const pubResponse = await PythonPublicationAPI.create({
        repository: item.pulp_href,
      });
      await waitForTaskUrl(pubResponse.data.task, {
        waitMs: 1000,
        multiplier: 1.2,
        bailAfter: 60,
      });

      const pubList = await PythonPublicationAPI.list({
        repository: item.pulp_href,
        ordering: '-pulp_created',
        limit: 1,
      });
      const publication = pubList.data.results[0];
      if (!publication) {
        throw new Error(t`Publication was not created`);
      }

      updateState({ step: 'distributing', progress: 70 });

      const distList = await PythonDistributionAPI.list({
        name: item.name,
        limit: 1,
      });

      let basePath = item.name;

      if (distList.data.results.length > 0) {
        const existingDist = distList.data.results[0];
        const distId = parsePulpIDFromURL(existingDist.pulp_href);
        basePath = existingDist.base_path;

        // A distribution can reference exactly one of repository/publication/repository_version.
        // If it was originally created with repository linkage, recreate it for publication linkage.
        if (existingDist.repository || existingDist.repository_version) {
          const deleteResponse = await PythonDistributionAPI.delete(distId);
          if (deleteResponse.data.task) {
            await waitForTaskUrl(deleteResponse.data.task, {
              waitMs: 500,
              multiplier: 1.2,
              bailAfter: 20,
            });
          }

          const createResponse = await PythonDistributionAPI.create({
            name: item.name,
            base_path: basePath,
            publication: publication.pulp_href,
          });

          if (createResponse.data.task) {
            await waitForTaskUrl(createResponse.data.task, {
              waitMs: 500,
              multiplier: 1.2,
              bailAfter: 20,
            });
          }
        } else {
          const updateResponse = await PythonDistributionAPI.update(distId, {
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
        const distResponse = await PythonDistributionAPI.create({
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

      const pipIndexUrl = `${getRepoURL(basePath)}simple/`;

      updateState({
        step: 'done',
        progress: 100,
        pipIndexUrl,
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

  const isRunning = ['syncing', 'publishing', 'distributing'].includes(
    state.step,
  );

  const stepLabel =
    state.step === 'syncing'
      ? t`Syncing repository...`
      : state.step === 'publishing'
        ? t`Creating publication...`
        : state.step === 'distributing'
          ? t`Creating distribution...`
          : state.step === 'done'
            ? t`Published successfully!`
            : state.step === 'error'
              ? t`Error`
              : t`Ready to publish`;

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
      {isRunning && (
        <Progress
          value={state.progress}
          title={stepLabel}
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

      {state.step === 'done' && state.pipIndexUrl && (
        <>
          <Alert
            variant='success'
            isInline
            title={t`Published successfully!`}
            style={{ marginBottom: '1rem' }}
          >
            {t`Your repository is now available as a Python package index.`}
          </Alert>

          <p style={{ marginBottom: '0.5rem' }}>
            <strong>{t`Pip index URL:`}</strong>
          </p>
          <ClipboardCopy isCode isReadOnly style={{ marginBottom: '1rem' }}>
            {state.pipIndexUrl}
          </ClipboardCopy>

          <p style={{ marginBottom: '0.5rem' }}>
            <strong>{t`Install example:`}</strong>
          </p>
          <ClipboardCopy isCode isReadOnly>
            {`pip install --index-url ${state.pipIndexUrl} six`}
          </ClipboardCopy>
        </>
      )}
    </Modal>
  );
};

export const pythonRepositoryPublishAction = Action({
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
