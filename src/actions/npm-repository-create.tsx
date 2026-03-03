import { msg } from '@lingui/core/macro';
import { Paths, formatPath } from 'src/paths';
import { Action } from './action';

export const npmRepositoryCreateAction = Action({
  title: msg`Add repository`,
  onClick: (_item, { navigate }) =>
    navigate(formatPath(Paths.npm.repository.edit, { name: '_' })),
});
