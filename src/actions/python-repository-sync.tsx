import { msg, t } from '@lingui/core/macro';
import { Button, Modal } from '@patternfly/react-core';
import { useEffect, useState } from 'react';
import { PythonRepositoryAPI } from 'src/api';
import { Spinner } from 'src/components';
import { handleHttpError, parsePulpIDFromURL, taskAlert } from 'src/utilities';
import { Action } from './action';

interface SyncModalProps {
  closeAction: () => void;
  name: string;
  syncAction: () => Promise<void>;
}

const SyncModal = ({ closeAction, syncAction, name }: SyncModalProps) => {
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setPending(false);
  }, [name]);

  if (!name) {
    return null;
  }

  return (
    <Modal
      actions={[
        <Button
          key='sync'
          onClick={() => {
            setPending(true);
            syncAction()
              .then(closeAction)
              .finally(() => setPending(false));
          }}
          variant='primary'
          isDisabled={pending}
        >
          {t`Sync`}
          {pending && <Spinner size='sm' />}
        </Button>,
        <Button key='close' onClick={closeAction} variant='link'>
          {t`Close`}
        </Button>,
      ]}
      isOpen
      onClose={closeAction}
      title={t`Sync repository "${name}"`}
      variant='small'
    >
      {t`Sync will pull package metadata and content from the remote configured on this repository.`}
    </Modal>
  );
};

export const pythonRepositorySyncAction = Action({
  title: msg`Sync`,
  modal: ({ addAlert, query, setState, state }) =>
    state.syncModalOpen ? (
      <SyncModal
        closeAction={() => setState({ syncModalOpen: null })}
        syncAction={() =>
          syncRepository(state.syncModalOpen, { addAlert, query })
        }
        name={state.syncModalOpen.name}
      />
    ) : null,
  onClick: ({ name, pulp_href }, { setState }) =>
    setState({ syncModalOpen: { name, pulp_href } }),
  disabled: ({ remote, last_sync_task }) => {
    if (!remote) {
      return t`There are no remotes associated with this repository.`;
    }

    if (
      last_sync_task &&
      ['running', 'waiting'].includes(last_sync_task.state)
    ) {
      return t`Sync task is already queued.`;
    }

    return null;
  },
});

function syncRepository({ name, pulp_href }, { addAlert, query }) {
  const pulpId = parsePulpIDFromURL(pulp_href);
  return PythonRepositoryAPI.sync(pulpId, {})
    .then(({ data }) => {
      addAlert(taskAlert(data.task, t`Sync started for repository "${name}".`));
      query();
    })
    .catch(
      handleHttpError(
        t`Failed to sync repository "${name}"`,
        () => null,
        addAlert,
      ),
    );
}
