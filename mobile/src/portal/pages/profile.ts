import { parse } from 'node-html-parser';
import { PortalError } from '../http/errors';
import { cellsOf } from '../http/html';
import type { Profile } from '../types';

export function parseProfile(html: string): Profile {
  const profile: Profile = {};
  parse(html)
    .querySelectorAll('tr')
    .forEach((row) => {
      const cells = cellsOf(row);
      const label = cells[0];
      const value = cells[cells.length - 1];
      if (cells.length < 2 || !value) return;

      if (/Student Name/i.test(label)) profile.studentName = value;
      else if (/Register No/i.test(label)) profile.registerNo = value;
      else if (/Semester/i.test(label)) profile.semester = value;
      else if (/Specialization|Branch/i.test(label)) profile.specialization = value;
      else if (/Department/i.test(label)) profile.department = value;
      else if (/D\.O\.B|Date of Birth|DOB/i.test(label)) {
        const [dob, gender] = value.split(/\/(?=\s*[A-Za-z])/).map((part) => part.trim());
        profile.dob = dob;
        if (gender) profile.gender = gender;
      } else if (/Gender/i.test(label)) profile.gender = value;
      else if (/Institution|School|College/i.test(label)) profile.institution = value;
      else if (/Program/i.test(label)) {
        const [program, section] = value.split('/');
        profile.program = program.trim();
        if (section) profile.section = section.trim().replace(/^'+|'+$/g, '');
      }
    });
  if (!profile.studentName && !profile.registerNo) throw new PortalError('format');
  return profile;
}

export function parsePhotoSource(html: string): string | null {
  const image = parse(html).querySelector(
    "div.profile_pic img, img.profile_pic, img[src*='photo'], img[src*='Student']",
  );
  return image?.getAttribute('src')?.trim() || null;
}
