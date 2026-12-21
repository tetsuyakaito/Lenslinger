import './base.css'
import { TITLE } from './game'
document.title = TITLE
const reviewId = new URLSearchParams(location.search).get('review')
if (reviewId) void import('./review').then((m) => m.review(reviewId))
else void import('./app')
