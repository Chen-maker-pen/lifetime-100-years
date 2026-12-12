import { runThazin } from '../engine';
import { farmExtension } from './index';
import { FARM_START } from './layout';
import './farm.css';

runThazin({ solo: false, start: FARM_START, extension: farmExtension });
