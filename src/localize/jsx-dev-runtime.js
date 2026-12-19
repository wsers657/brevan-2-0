import {jsxDEV as renderDev, Fragment} from 'react/jsx-dev-runtime'
import {localizeProps} from '../i18n'
export {Fragment}
export const jsxDEV=(type,props,...args)=>renderDev(type,localizeProps(type,props),...args)
