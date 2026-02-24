import { msg } from '@lingui/core/macro';
import { Paths, formatPath } from 'src/paths';
import { Action } from './action';

export const pythonRemoteCreateAction = Action({
  title: msg`Add remote`,
  onClick: (_item, { navigate }) =>
    navigate(formatPath(Paths.python.remote.edit, { name: '_' })),
});
