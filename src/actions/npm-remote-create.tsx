import { msg } from '@lingui/core/macro';
import { Paths, formatPath } from 'src/paths';
import { Action } from './action';

export const npmRemoteCreateAction = Action({
  title: msg`Add remote`,
  onClick: (_item, { navigate }) =>
    navigate(formatPath(Paths.npm.remote.edit, { name: '_' })),
});
