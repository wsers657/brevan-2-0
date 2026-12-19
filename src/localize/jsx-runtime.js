// React's JSX runtime is the boundary between the case data and its display.
// Component props, form values, event handlers and identity keys pass through unchanged.
import {jsx as renderOne,jsxs as renderMany,Fragment} from 'react/jsx-runtime'
import {localizeProps} from '../i18n'
export {Fragment}
export const jsx=(type,props,key)=>renderOne(type,localizeProps(type,props),key)
export const jsxs=(type,props,key)=>renderMany(type,localizeProps(type,props),key)
